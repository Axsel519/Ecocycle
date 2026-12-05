import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import Header from "../Components/Header";
import "../Styles/Delivery.css";

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

const POINTS_PER_EGP = 10;
const PRIVACY_HIDE_DELAY_SECONDS = 20;
const API_BASE = "http://localhost:5000/api";

const TILE_LAYERS = {
  street: {
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: '&copy; <a href="https://www.openstreetmap.org/">OSM</a>',
  },
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution:
      "Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics",
  },
};

const maskCustomerData = (order) => ({
  ...order,
  isMasked: true,
  requesterName: "Client Data Protected",
  requesterPhone: null,
  address: "Address hidden for customer privacy",
  lat: null,
  lng: null,
});

function Delivery() {
  const navigate = useNavigate();
  const [currentDriver, setCurrentDriver] = useState(null);
  const [driverPoints, setDriverPoints] = useState(0);

  const [orders, setOrders] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [filterStatus, setFilterStatus] = useState("All");
  const [loading, setLoading] = useState(true);
  const [isAuthorized, setIsAuthorized] = useState(false);

  const [mapType, setMapType] = useState("street");
  const [privacyTimers, setPrivacyTimers] = useState({});

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const tileLayerRef = useRef(null);
  const markerRef = useRef(null);

  useEffect(() => {
    const storedUser = localStorage.getItem("user");
    const token = localStorage.getItem("authToken");

    if (!storedUser || !token) {
      navigate("/login");
      return;
    }

    try {
      const parsed = JSON.parse(storedUser);
      if (parsed.role !== "delivery" && parsed.role !== "admin") {
        navigate("/");
        return;
      }
      setIsAuthorized(true);
      setCurrentDriver(parsed);
      setDriverPoints(Number(parsed.points || 0));

      fetch(`${API_BASE}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((fresh) => {
          if (fresh) {
            setCurrentDriver(fresh);
            setDriverPoints(Number(fresh.points || 0));
            localStorage.setItem("user", JSON.stringify(fresh));
          }
        })
        .catch(() => {});

      fetchOrders(token, parsed);
    } catch {
      navigate("/login");
    }
  }, [navigate]);

  const fetchOrders = async (token, driverObj) => {
    try {
      const response = await fetch(`${API_BASE}/pickups`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();

      if (response.ok && Array.isArray(data)) {
        const driverId = String(driverObj?.id || driverObj?._id || "");
        const isAdmin = driverObj?.role === "admin";

        const visibleOrders = data.filter((item) => {
          if (isAdmin) return true;
          if (item.status === "Pending") return true;
          const ownerId = String(item.assignedDriver || "");
          return !ownerId || ownerId === driverId;
        });

        const formatted = visibleOrders.map((item) => {
          const baseOrder = {
            ...item,
            lat: item.latitude || 30.0444,
            lng: item.longitude || 31.2357,
            itemsText: Object.entries(item.items || {})
              .filter(([, qty]) => qty > 0)
              .map(([key, qty]) => `${qty} ${key}`)
              .join(", "),
          };

          if (!isAdmin && item.status === "Completed") {
            return maskCustomerData(baseOrder);
          }

          return { ...baseOrder, isMasked: false };
        });

        setOrders(formatted);
        if (formatted.length > 0) {
          setSelectedOrder(formatted[0]);
        }
      }
    } catch (err) {
      console.error("Failed to load delivery orders:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (Object.keys(privacyTimers).length === 0) return;

    const interval = setInterval(() => {
      setPrivacyTimers((prev) => {
        const next = { ...prev };
        const expiredIds = [];

        Object.entries(next).forEach(([id, sec]) => {
          if (sec <= 1) {
            delete next[id];
            expiredIds.push(id);
          } else {
            next[id] = sec - 1;
          }
        });

        if (expiredIds.length > 0) {
          setOrders((prevOrders) =>
            prevOrders.map((o) =>
              expiredIds.includes(String(o.id)) ? maskCustomerData(o) : o,
            ),
          );
          setSelectedOrder((prevSel) =>
            prevSel && expiredIds.includes(String(prevSel.id))
              ? maskCustomerData(prevSel)
              : prevSel,
          );
        }

        return next;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [privacyTimers]);

  const showInteractiveMap = Boolean(selectedOrder && !selectedOrder.isMasked);

  useEffect(() => {
    if (!isAuthorized || !showInteractiveMap || !mapContainerRef.current)
      return;

    if (mapInstanceRef.current) return;

    const initialLat = selectedOrder?.lat || 30.0444;
    const initialLng = selectedOrder?.lng || 31.2357;

    const map = L.map(mapContainerRef.current).setView(
      [initialLat, initialLng],
      14,
    );

    const layer = L.tileLayer(TILE_LAYERS[mapType].url, {
      attribution: TILE_LAYERS[mapType].attribution,
      maxZoom: 19,
    }).addTo(map);
    tileLayerRef.current = layer;

    if (selectedOrder?.lat && selectedOrder?.lng) {
      const marker = L.marker([initialLat, initialLng]).addTo(map);
      marker
        .bindPopup(
          `<b>${selectedOrder.requesterName}</b><br/>${selectedOrder.address}`,
        )
        .openPopup();
      markerRef.current = marker;
    }

    mapInstanceRef.current = map;

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        tileLayerRef.current = null;
        markerRef.current = null;
      }
    };
  }, [isAuthorized, showInteractiveMap]);

  useEffect(() => {
    if (!mapInstanceRef.current) return;

    if (tileLayerRef.current) {
      mapInstanceRef.current.removeLayer(tileLayerRef.current);
    }

    const nextLayer = L.tileLayer(TILE_LAYERS[mapType].url, {
      attribution: TILE_LAYERS[mapType].attribution,
      maxZoom: 19,
    }).addTo(mapInstanceRef.current);

    tileLayerRef.current = nextLayer;
  }, [mapType]);

  useEffect(() => {
    if (
      mapInstanceRef.current &&
      selectedOrder &&
      !selectedOrder.isMasked &&
      selectedOrder.lat &&
      selectedOrder.lng
    ) {
      const { lat, lng, requesterName, address } = selectedOrder;
      mapInstanceRef.current.flyTo([lat, lng], 15, { duration: 1.2 });

      if (markerRef.current) {
        markerRef.current.setLatLng([lat, lng]);
        markerRef.current
          .bindPopup(`<b>${requesterName}</b><br/>${address}`)
          .openPopup();
      } else {
        const marker = L.marker([lat, lng]).addTo(mapInstanceRef.current);
        marker.bindPopup(`<b>${requesterName}</b><br/>${address}`).openPopup();
        markerRef.current = marker;
      }
    }
  }, [selectedOrder]);

  const calculateDriverBonus = (order) => {
    const orderPoints =
      Number(order?.totalEstimation) ||
      Math.round((Number(order?.totalPrice) || 0) * POINTS_PER_EGP);
    const tenPercent = Math.round(orderPoints * 0.1);
    return Math.max(5 * POINTS_PER_EGP, tenPercent);
  };

  const pointsToEGP = (pts) =>
    Number((Number(pts || 0) / POINTS_PER_EGP).toFixed(2));

  const formatOrderSchedule = (order) => {
    if (!order) return "Not specified";

    if (order.schedule) {
      if (typeof order.schedule === "string") {
        return order.schedule;
      }
      if (typeof order.schedule === "object") {
        const parts = [
          order.schedule.date,
          order.schedule.time || order.schedule.slot,
        ].filter(Boolean);
        if (parts.length > 0) return parts.join(" • ");
      }
    }

    if (order.createdAt) {
      return `Submitted: ${new Date(order.createdAt).toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })}`;
    }

    return "As soon as possible";
  };

  const hideOrderImmediately = (orderId) => {
    const idStr = String(orderId);
    setPrivacyTimers((prev) => {
      const copy = { ...prev };
      delete copy[idStr];
      return copy;
    });
    setOrders((prev) =>
      prev.map((o) => (String(o.id) === idStr ? maskCustomerData(o) : o)),
    );
    setSelectedOrder((prev) => (prev ? maskCustomerData(prev) : null));
  };

  const handleStatusChange = async (orderId, newStatus) => {
    const token = localStorage.getItem("authToken");
    const driverId = String(currentDriver?.id || currentDriver?._id || "");
    const targetOrder = orders.find((o) => o.id === orderId);

    try {
      const response = await fetch(`${API_BASE}/pickups/${orderId}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: newStatus,
        }),
      });

      const updated = await response.json();
      if (!response.ok) {
        alert(updated.message || "Failed to update status");
        return;
      }

      setOrders((prev) =>
        prev.map((order) =>
          order.id === orderId ? { ...order, status: newStatus } : order,
        ),
      );
      if (selectedOrder?.id === orderId) {
        setSelectedOrder((prev) => ({
          ...prev,
          status: newStatus,
        }));
      }

      if (
        newStatus === "Completed" &&
        targetOrder?.status !== "Completed" &&
        currentDriver?.role === "delivery"
      ) {
        setPrivacyTimers((prev) => ({
          ...prev,
          [String(orderId)]: PRIVACY_HIDE_DELAY_SECONDS,
        }));

        const earnedBonus =
          updated.driverBonus || calculateDriverBonus(targetOrder);
        const newTotalPoints =
          typeof updated.driverPoints === "number"
            ? updated.driverPoints
            : driverPoints + earnedBonus;

        setDriverPoints(newTotalPoints);

        if (typeof updated.driverPoints !== "number" && driverId) {
          fetch(`${API_BASE}/users/${driverId}/points`, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ amount: earnedBonus }),
          }).catch(() => {});
        }

        try {
          const stored = JSON.parse(localStorage.getItem("user") || "{}");
          stored.points = newTotalPoints;
          localStorage.setItem("user", JSON.stringify(stored));
          window.dispatchEvent(new Event("userUpdated"));
        } catch {}

        alert(
          `Great job ${currentDriver.name}! You earned +${earnedBonus} Driver EcoPoints (= ${pointsToEGP(earnedBonus)} EGP). Customer details will be automatically hidden in ${PRIVACY_HIDE_DELAY_SECONDS} seconds for privacy.`,
        );
      }
    } catch (err) {
      console.error("Status update failed:", err);
      alert("Server connection error.");
    }
  };

  const filteredOrders = orders.filter((order) =>
    filterStatus === "All" ? true : order.status === filterStatus,
  );

  const pendingCount = orders.filter((o) => o.status === "Pending").length;
  const completedCount = orders.filter((o) => o.status === "Completed").length;

  if (!isAuthorized) return null;

  const remainingPrivacySeconds = selectedOrder
    ? privacyTimers[String(selectedOrder.id)]
    : null;

  return (
    <div className="delivery-page-wrapper">
      <Header />

      <div className="delivery-container">
        <div className="delivery-banner">
          <div className="banner-left">
            <span className="courier-badge">
              <i className="bi bi-bicycle"></i> COURIER & LOGISTICS PORTAL
            </span>
            <h1>Welcome, {currentDriver?.name || "EcoCourier"}</h1>
            <p>
              Complete pickups to earn personal Driver EcoPoints (10 Pts = 1
              EGP) and climb the courier leaderboard.
            </p>
          </div>

          <div className="driver-stats">
            <div className="d-stat-box">
              <span className="d-stat-title">Available Pickups</span>
              <span className="d-stat-num">{pendingCount}</span>
            </div>
            <div className="d-stat-box success">
              <span className="d-stat-title">My Completed</span>
              <span className="d-stat-num">{completedCount}</span>
            </div>
            <div className="d-stat-box points-highlight">
              <span className="d-stat-title">
                My EcoPoints ({pointsToEGP(driverPoints)} EGP)
              </span>
              <span className="d-stat-num">
                {driverPoints.toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        <div className="delivery-grid">
          <div className="orders-list-card">
            <div className="card-header-flex">
              <h2 className="card-title">
                <i className="bi bi-list-check"></i> Assigned Pickups (
                {filteredOrders.length})
              </h2>

              <div className="filter-tabs">
                {["All", "Pending", "In Progress", "Completed"].map(
                  (status) => (
                    <button
                      type="button"
                      key={status}
                      className={`filter-btn ${filterStatus === status ? "active" : ""}`}
                      onClick={() => setFilterStatus(status)}
                    >
                      {status}
                    </button>
                  ),
                )}
              </div>
            </div>

            <div className="orders-scroll-list">
              {loading ? (
                <div className="no-orders-found">
                  <p>Loading pickup requests...</p>
                </div>
              ) : filteredOrders.length === 0 ? (
                <div className="no-orders-found">
                  <i className="bi bi-inbox"></i>
                  <p>No orders found for this status.</p>
                </div>
              ) : (
                filteredOrders.map((order) => {
                  const bonusPts = calculateDriverBonus(order);
                  const timerSec = privacyTimers[String(order.id)];

                  return (
                    <div
                      key={order.id}
                      className={`order-item ${selectedOrder?.id === order.id ? "active" : ""}`}
                      onClick={() => setSelectedOrder(order)}
                    >
                      <div className="order-item-header">
                        <span className="order-id">{order.code}</span>
                        <span
                          className={`status-badge ${order.status.toLowerCase().replace(" ", "-")}`}
                        >
                          {order.status}
                        </span>
                      </div>

                      {order.isMasked ? (
                        <>
                          <h4 className="customer-name masked">
                            <i className="bi bi-shield-lock-fill"></i> Customer
                            Info Protected
                          </h4>
                          <p className="order-address masked">
                            Details archived after delivery completion
                          </p>
                        </>
                      ) : (
                        <>
                          <h4 className="customer-name">
                            {order.requesterName}
                          </h4>
                          <p className="order-address">
                            <i className="bi bi-geo-alt-fill"></i>
                            <span>{order.address}</span>
                          </p>
                          <p className="order-schedule-line">
                            <i className="bi bi-clock-fill"></i>
                            <span>{formatOrderSchedule(order)}</span>
                          </p>
                        </>
                      )}

                      {timerSec > 0 && (
                        <div className="privacy-countdown-pill">
                          <i className="bi bi-shield-exclamation"></i>
                          <span>Hiding customer details in {timerSec}s...</span>
                        </div>
                      )}

                      <div className="order-item-footer">
                        <span className="order-items-summary">
                          {order.isMasked
                            ? "Completed Pickup"
                            : order.itemsText || "Recyclables"}
                        </span>
                        <span className="payout-tag">
                          +{bonusPts} Pts ({pointsToEGP(bonusPts)} EGP)
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="map-details-card">
            {selectedOrder ? (
              selectedOrder.isMasked ? (
                <div className="privacy-masked-box">
                  <div className="privacy-shield-circle">
                    <i className="bi bi-shield-lock-fill"></i>
                  </div>

                  <span className="privacy-order-tag">
                    {selectedOrder.code} • COMPLETED
                  </span>

                  <h2>Customer Details Hidden for Data Privacy</h2>

                  <p>
                    To protect EcoCycle client privacy and company data
                    security, customer name, phone number, address, and map
                    location are automatically removed once an order is
                    confirmed collected.
                  </p>

                  <div className="privacy-reward-banner">
                    <i className="bi bi-patch-check-fill"></i>
                    <span>
                      Your Reward Credited: +
                      {calculateDriverBonus(selectedOrder)} Driver Pts (
                      {pointsToEGP(calculateDriverBonus(selectedOrder))} EGP)
                    </span>
                  </div>
                </div>
              ) : (
                <>
                  {remainingPrivacySeconds > 0 && (
                    <div className="privacy-alert-bar">
                      <span className="privacy-alert-text">
                        <i className="bi bi-shield-lock"></i>
                        Privacy Protection: Customer info & map will auto-hide
                        in {remainingPrivacySeconds}s
                      </span>
                      <button
                        type="button"
                        className="hide-now-btn"
                        onClick={() => hideOrderImmediately(selectedOrder.id)}
                      >
                        Hide Now
                      </button>
                    </div>
                  )}

                  <div className="selected-details-box">
                    <div className="details-header">
                      <div>
                        <h2>{selectedOrder.requesterName}</h2>
                        <span className="order-id-sub">
                          {selectedOrder.code} •{" "}
                          {selectedOrder.source === "company"
                            ? "Corporate Bulk"
                            : "Personal Pickup"}{" "}
                          •{" "}
                          <strong className="order-reward-highlight">
                            Reward: +{calculateDriverBonus(selectedOrder)} Pts (
                            {pointsToEGP(calculateDriverBonus(selectedOrder))}{" "}
                            EGP)
                          </strong>
                        </span>
                      </div>

                      <div className="action-buttons-head">
                        <a
                          href={`tel:${selectedOrder.requesterPhone}`}
                          className="call-btn"
                        >
                          <i className="bi bi-telephone-fill"></i> Call
                        </a>

                        <a
                          href={`https://www.google.com/maps/dir/?api=1&destination=${selectedOrder.lat},${selectedOrder.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="google-maps-btn"
                        >
                          <i className="bi bi-navigation-fill"></i> Google Maps
                        </a>
                      </div>
                    </div>

                    <div className="info-row">
                      <div className="info-block">
                        <label>Pickup Address:</label>
                        <p>{selectedOrder.address}</p>
                      </div>
                      <div className="info-block">
                        <label>Materials to Collect:</label>
                        <p>{selectedOrder.itemsText}</p>
                      </div>
                      <div className="info-block span-full">
                        <label>
                          <i className="bi bi-calendar-event"></i>
                          Preferred Date & Time:
                        </label>
                        <p className="schedule-highlight">
                          {formatOrderSchedule(selectedOrder)}
                        </p>
                      </div>
                    </div>

                    <div className="status-actions-bar">
                      <label>Update Delivery Status:</label>
                      <div>
                        {selectedOrder.status === "Pending" && (
                          <button
                            type="button"
                            className="status-btn start-btn"
                            onClick={() =>
                              handleStatusChange(
                                selectedOrder.id,
                                "In Progress",
                              )
                            }
                          >
                            <i className="bi bi-play-fill"></i> Start Pickup
                            Trip
                          </button>
                        )}

                        {selectedOrder.status === "In Progress" && (
                          <button
                            type="button"
                            className="status-btn complete-btn"
                            onClick={() =>
                              handleStatusChange(selectedOrder.id, "Completed")
                            }
                          >
                            <i className="bi bi-check-circle-fill"></i> Confirm
                            Collected (+{calculateDriverBonus(selectedOrder)}{" "}
                            Pts)
                          </button>
                        )}

                        {selectedOrder.status === "Completed" && (
                          <span className="completed-tag">
                            <i className="bi bi-patch-check-fill"></i> Order
                            Completed
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="map-wrapper">
                    <div className="map-layer-controls">
                      <button
                        type="button"
                        className={`map-type-btn ${mapType === "street" ? "active" : ""}`}
                        onClick={() => setMapType("street")}
                      >
                        <i className="bi bi-map-fill"></i> Map
                      </button>

                      <button
                        type="button"
                        className={`map-type-btn ${mapType === "satellite" ? "active" : ""}`}
                        onClick={() => setMapType("satellite")}
                      >
                        <i className="bi bi-globe-americas"></i> Satellite
                      </button>
                    </div>

                    <div
                      ref={mapContainerRef}
                      className="leaflet-map-container"
                    ></div>
                  </div>
                </>
              )
            ) : (
              <div className="no-order-selected">
                <i className="bi bi-map"></i>
                <p>Select a pickup order to view map and customer details</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default Delivery;
