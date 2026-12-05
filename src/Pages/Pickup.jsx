import React, { useState, useEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import Header from "../Components/Header";
import "../Styles/Pickup.css";

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

const POINTS_PER_EGP = 10;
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

const wasteItemsList = [
  {
    id: "paper",
    label: "Paper",
    unitPrice: 0.02,
    icon: "bi bi-file-earmark-text",
  },
  {
    id: "Cardboard",
    label: "Cardboard",
    unitPrice: 1.2,
    icon: "bi bi-box-seam",
  },
  {
    id: "cans",
    label: "Cans",
    unitPrice: 0.25,
    icon: "bi bi-trash2",
  },
  {
    id: "plastic",
    label: "Plastic Containers",
    unitPrice: 0.2,
    icon: "bi bi-droplet",
  },
];

const DEFAULT_QUANTITIES = {
  paper: 0,
  Cardboard: 0,
  cans: 0,
  plastic: 0,
};

const matchWasteId = (rawId) => {
  if (!rawId) return null;
  const target = String(rawId).trim().toLowerCase();
  const found = wasteItemsList.find((w) => w.id.toLowerCase() === target);
  return found ? found.id : null;
};

const buildQuantitiesFromScanned = (
  scanned,
  baseQuantities = DEFAULT_QUANTITIES,
) => {
  const next = { ...baseQuantities };
  const highlightedIds = new Set();

  if (!scanned) {
    return { quantities: next, highlightedIds };
  }

  if (scanned.items && typeof scanned.items === "object") {
    Object.entries(scanned.items).forEach(([rawKey, rawQty]) => {
      const matchedId = matchWasteId(rawKey);
      const qtyNum = Number(rawQty);
      if (matchedId && Number.isFinite(qtyNum) && qtyNum > 0) {
        next[matchedId] = (next[matchedId] || 0) + Math.round(qtyNum);
        highlightedIds.add(matchedId);
      }
    });
    return { quantities: next, highlightedIds };
  }

  const singleId = matchWasteId(scanned.id);
  if (singleId) {
    const qtyNum = Number(scanned.quantity);
    next[singleId] =
      (next[singleId] || 0) +
      (Number.isFinite(qtyNum) && qtyNum > 0 ? Math.round(qtyNum) : 1);
    highlightedIds.add(singleId);
  }

  return { quantities: next, highlightedIds };
};

function Pickup() {
  const navigate = useNavigate();
  const location = useLocation();
  const incomingScannedItem = location.state?.scannedItem || null;

  const [position, setPosition] = useState([30.0444, 31.2357]);
  const [address, setAddress] = useState("Cairo, Egypt");
  const [pickupType, setPickupType] = useState("home");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");

  const [isLocating, setIsLocating] = useState(false);
  const [gpsAccuracy, setGpsAccuracy] = useState(null);
  const [mapSearchQuery, setMapSearchQuery] = useState("");
  const [isSearchingMap, setIsSearchingMap] = useState(false);

  const [quantities, setQuantities] = useState(() => {
    const { quantities: initial } =
      buildQuantitiesFromScanned(incomingScannedItem);
    return initial;
  });

  const [highlightedWasteIds, setHighlightedWasteIds] = useState(() => {
    const { highlightedIds } = buildQuantitiesFromScanned(incomingScannedItem);
    return highlightedIds;
  });

  const [scannedBanner, setScannedBanner] = useState(incomingScannedItem);
  const [mapType, setMapType] = useState("street");
  const [errorMsg, setErrorMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [thankYouModal, setThankYouModal] = useState(null);

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const tileLayerRef = useRef(null);
  const markerRef = useRef(null);
  const accuracyCircleRef = useRef(null);

  useEffect(() => {
    const scanned = location.state?.scannedItem;
    if (!scanned) return;

    const { quantities: updatedQuantities, highlightedIds } =
      buildQuantitiesFromScanned(scanned, DEFAULT_QUANTITIES);

    setQuantities(updatedQuantities);
    setHighlightedWasteIds(highlightedIds);
    setScannedBanner(scanned);
  }, [location.state]);

  const fetchAddressFromCoords = async (lat, lng) => {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&accept-language=en,ar`,
      );
      const data = await res.json();
      if (data?.display_name) {
        setAddress(data.display_name);
      }
    } catch (err) {
      console.error("Geocoding failed:", err);
    }
  };

  const moveMapToCoords = (lat, lng, accuracyMeters = null, zoom = 16) => {
    setPosition([lat, lng]);
    setGpsAccuracy(accuracyMeters ? Math.round(accuracyMeters) : null);

    if (mapInstanceRef.current && markerRef.current) {
      mapInstanceRef.current.flyTo([lat, lng], zoom, { duration: 1.2 });
      markerRef.current.setLatLng([lat, lng]);

      if (accuracyCircleRef.current) {
        mapInstanceRef.current.removeLayer(accuracyCircleRef.current);
        accuracyCircleRef.current = null;
      }

      if (accuracyMeters && accuracyMeters < 2000) {
        accuracyCircleRef.current = L.circle([lat, lng], {
          radius: accuracyMeters,
          color: "#0d5c46",
          fillColor: "#10b981",
          fillOpacity: 0.15,
          weight: 1.5,
        }).addTo(mapInstanceRef.current);
      }
    }

    fetchAddressFromCoords(lat, lng);
  };

  const handleGetCurrentLocation = (silent = false) => {
    if (!navigator.geolocation) {
      if (!silent) {
        setErrorMsg("Geolocation is not supported by your browser.");
      }
      return;
    }

    setIsLocating(true);
    if (!silent) setErrorMsg("");

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        moveMapToCoords(latitude, longitude, accuracy, 16);
        setIsLocating(false);
        setErrorMsg("");
      },
      () => {
        setIsLocating(false);
        if (!silent) {
          setErrorMsg(
            "Unable to access GPS. Please enable Location permission in your browser or search for your area on the map.",
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      },
    );
  };

  const handleMapSearch = async (e) => {
    if (e) e.preventDefault();
    const query = mapSearchQuery.trim();
    if (!query || isSearchingMap) return;

    const coordMatch = query.match(
      /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/,
    );
    if (coordMatch) {
      const lat = parseFloat(coordMatch[1]);
      const lng = parseFloat(coordMatch[2]);
      if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        moveMapToCoords(lat, lng, null, 16);
        setErrorMsg("");
        return;
      }
    }

    setIsSearchingMap(true);
    setErrorMsg("");

    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
          query,
        )}&limit=1`,
      );
      const results = await res.json();

      if (Array.isArray(results) && results.length > 0) {
        const lat = parseFloat(results[0].lat);
        const lon = parseFloat(results[0].lon);
        moveMapToCoords(lat, lon, null, 15);
        if (results[0].display_name) {
          setAddress(results[0].display_name);
        }
      } else {
        setErrorMsg(
          `Location "${query}" not found. Try a nearby street or district name.`,
        );
      }
    } catch (err) {
      console.error("Map search failed:", err);
      setErrorMsg("Failed to search location. Please try again.");
    } finally {
      setIsSearchingMap(false);
    }
  };

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      zoomControl: false,
    }).setView(position, 13);

    L.control.zoom({ position: "bottomleft" }).addTo(map);

    const layer = L.tileLayer(TILE_LAYERS[mapType].url, {
      attribution: TILE_LAYERS[mapType].attribution,
      maxZoom: 19,
    }).addTo(map);
    tileLayerRef.current = layer;

    const marker = L.marker(position, { draggable: true }).addTo(map);
    marker.on("dragend", () => {
      const { lat, lng } = marker.getLatLng();
      setPosition([lat, lng]);
      setGpsAccuracy(null);
      if (accuracyCircleRef.current && mapInstanceRef.current) {
        mapInstanceRef.current.removeLayer(accuracyCircleRef.current);
        accuracyCircleRef.current = null;
      }
      fetchAddressFromCoords(lat, lng);
    });

    map.on("click", (e) => {
      const { lat, lng } = e.latlng;
      setPosition([lat, lng]);
      setGpsAccuracy(null);
      if (accuracyCircleRef.current && mapInstanceRef.current) {
        mapInstanceRef.current.removeLayer(accuracyCircleRef.current);
        accuracyCircleRef.current = null;
      }
      marker.setLatLng([lat, lng]);
      fetchAddressFromCoords(lat, lng);
    });

    mapInstanceRef.current = map;
    markerRef.current = marker;

    handleGetCurrentLocation(true);

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        tileLayerRef.current = null;
        accuracyCircleRef.current = null;
      }
    };
  }, []);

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

  const updateQuantity = (id, delta) => {
    setQuantities((prev) => ({
      ...prev,
      [id]: Math.max(0, (prev[id] || 0) + delta),
    }));
  };

  const rawTotalEGP = wasteItemsList.reduce(
    (sum, item) => sum + (quantities[item.id] || 0) * item.unitPrice,
    0,
  );
  const totalEGP = Number(rawTotalEGP.toFixed(3));
  const totalPoints = Math.round(rawTotalEGP * POINTS_PER_EGP * 100) / 100;

  const hasMultipleScannedItems =
    scannedBanner?.items &&
    typeof scannedBanner.items === "object" &&
    Object.keys(scannedBanner.items).length > 1;

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    setErrorMsg("");

    const token = localStorage.getItem("authToken");
    if (!token) {
      setErrorMsg("You must be logged in first to submit a pickup order.");
      setTimeout(() => navigate("/login"), 1500);
      return;
    }

    if (!address.trim()) {
      setErrorMsg("Please enter or select your pickup address on the map.");
      return;
    }

    if (totalPoints <= 0) {
      setErrorMsg(
        "Please select at least one recyclable item before submitting.",
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch(`${API_BASE}/pickups`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          address: address.trim(),
          latitude: position[0],
          longitude: position[1],
          pickupType,
          schedule: { date, time },
          items: quantities,
          totalPrice: totalEGP,
          totalEstimation: totalPoints,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        const serverMsg = Array.isArray(data.message)
          ? data.message.join(", ")
          : data.message;
        setErrorMsg(serverMsg || "Failed to submit pickup order.");
        return;
      }

      setThankYouModal({
        code: data.code || "REQ-NEW",
        points: totalPoints,
        egpValue: totalEGP,
        status: data.status || "Awaiting Admin",
      });
    } catch (err) {
      console.error("Pickup request failed:", err);
      setErrorMsg(
        "Cannot connect to server (Port 5000). Please make sure the backend is running.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="pickup-page-container">
      <Header />

      <div className="pickup-content-wrapper">
        <h1 className="pickup-header">
          SCHEDULE A <span className="green-text">PICKUP</span>
        </h1>

        <div className="pickup-content">
          <div className="map-section">
            <div className="map-top-controls">
              <form className="map-search-form" onSubmit={handleMapSearch}>
                <input
                  type="text"
                  className="map-search-input"
                  placeholder="Search area or lat, lng..."
                  value={mapSearchQuery}
                  onChange={(e) => setMapSearchQuery(e.target.value)}
                />
                <button
                  type="submit"
                  className="map-search-btn"
                  disabled={isSearchingMap}
                  aria-label="Search Map"
                >
                  <i className="bi bi-search"></i>
                </button>
              </form>

              <div className="map-layer-switcher">
                <button
                  type="button"
                  className={`map-layer-btn ${mapType === "street" ? "active" : ""}`}
                  onClick={() => setMapType("street")}
                >
                  <i className="bi bi-map-fill"></i> Map
                </button>

                <button
                  type="button"
                  className={`map-layer-btn ${mapType === "satellite" ? "active" : ""}`}
                  onClick={() => setMapType("satellite")}
                >
                  <i className="bi bi-globe-americas"></i> Satellite
                </button>
              </div>
            </div>

            <button
              type="button"
              className="gps-floating-btn"
              onClick={() => handleGetCurrentLocation(false)}
              disabled={isLocating}
            >
              <i
                className={`bi ${
                  isLocating ? "bi-arrow-repeat" : "bi-crosshair2"
                }`}
              ></i>
              {isLocating ? "Detecting GPS..." : "Use My GPS"}
            </button>

            <div className="map-coords-badge">
              <i className="bi bi-geo-alt-fill"></i>
              <span>
                {position[0].toFixed(4)}, {position[1].toFixed(4)}
                {gpsAccuracy ? ` (±${gpsAccuracy}m)` : ""}
              </span>
            </div>

            <div ref={mapContainerRef} className="interactive-map"></div>
          </div>

          <form className="form-section" onSubmit={handleSubmit}>
            {scannedBanner && (
              <div className="scanned-info-banner">
                <span className="scanned-banner-text">
                  <i className="bi bi-cpu-fill"></i>
                  <span>
                    Auto-filled from AI Scanner:{" "}
                    <strong>
                      {hasMultipleScannedItems
                        ? scannedBanner.label
                        : `${scannedBanner.quantity || 1}x ${scannedBanner.label}`}
                    </strong>
                  </span>
                </span>
                <button
                  type="button"
                  className="scanned-banner-close"
                  onClick={() => {
                    setScannedBanner(null);
                    setHighlightedWasteIds(new Set());
                  }}
                >
                  ×
                </button>
              </div>
            )}

            {errorMsg && (
              <div className="pickup-error-alert">
                <i className="bi bi-exclamation-circle-fill"></i>
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="form-group">
              <div className="address-label-row">
                <label className="form-label">Pickup Address</label>
                <button
                  type="button"
                  className="inline-gps-btn"
                  onClick={() => handleGetCurrentLocation(false)}
                  disabled={isLocating}
                >
                  <i className="bi bi-geo-fill"></i>
                  {isLocating ? "Locating..." : "Auto-fill with GPS"}
                </button>
              </div>
              <input
                type="text"
                className="form-input"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Click on the map, drag pin, or use GPS..."
              />
            </div>

            <div className="form-group">
              <label className="form-label">Pickup Location Type</label>
              <div className="pickup-type-options">
                <div
                  className={`type-card ${pickupType === "home" ? "active" : ""}`}
                  onClick={() => setPickupType("home")}
                >
                  <div className="type-icon">
                    <i className="bi bi-house-door-fill"></i>
                  </div>
                  <span className="type-title">Home Pickup</span>
                </div>

                <div
                  className={`type-card ${pickupType === "office" ? "active" : ""}`}
                  onClick={() => setPickupType("office")}
                >
                  <div className="type-icon">
                    <i className="bi bi-building"></i>
                  </div>
                  <span className="type-title">Office / Store</span>
                </div>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Preferred Date & Time</label>
              <div className="date-time-inputs">
                <div className="input-with-icon">
                  <span className="icon">
                    <i className="bi bi-calendar-event"></i>
                  </span>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </div>

                <div className="input-with-icon">
                  <span className="icon">
                    <i className="bi bi-clock"></i>
                  </span>
                  <input
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Select Recyclable Items</label>
              <div className="waste-list-container">
                {wasteItemsList.map((item) => {
                  const isHighlighted = highlightedWasteIds.has(item.id);
                  return (
                    <div
                      className={`waste-item-row ${isHighlighted ? "highlighted" : ""}`}
                      key={item.id}
                    >
                      <div className="waste-item-info">
                        <span className="waste-icon">
                          <i className={item.icon}></i>
                        </span>
                        <div>
                          <div className="waste-label">{item.label}</div>
                          <div className="unit-price">
                            ({item.unitPrice} EGP ={" "}
                            {item.unitPrice * POINTS_PER_EGP} Pts/unit)
                          </div>
                        </div>
                      </div>

                      <div className="quantity-counter">
                        <button
                          type="button"
                          className="counter-btn"
                          onClick={() => updateQuantity(item.id, -1)}
                        >
                          <i className="bi bi-dash-circle-fill"></i>
                        </button>
                        <span className="quantity-value">
                          {quantities[item.id] || 0}
                        </span>
                        <button
                          type="button"
                          className="counter-btn"
                          onClick={() => updateQuantity(item.id, 1)}
                        >
                          <i className="bi bi-plus-circle-fill"></i>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="point-estimation-group">
              <div className="estimation-row">
                <span className="estimation-text">
                  Estimated EcoPoints (10 Pts = 1 EGP • Value: {totalEGP} EGP):
                </span>
                <span className="estimation-value">
                  {totalPoints.toLocaleString()} Pts
                </span>
              </div>
            </div>

            <button
              type="submit"
              className="submit-btn"
              disabled={isSubmitting}
            >
              {isSubmitting ? "SENDING ORDER..." : "SUBMIT PICKUP REQUEST"}
            </button>
          </form>
        </div>
      </div>

      {thankYouModal && (
        <div className="thankyou-modal-overlay">
          <div className="thankyou-modal-card">
            <div className="thankyou-check-circle">
              <i className="bi bi-check-circle-fill"></i>
            </div>

            <h2>Thank You from EcoCycle!</h2>

            <p>
              Your recycling pickup request has been received and sent to the{" "}
              <strong>EcoCycle Admin Team</strong> for review and courier
              dispatch.
            </p>

            <div className="thankyou-summary-box">
              <div>
                <span className="thankyou-stat-label">ORDER CODE</span>
                <strong className="thankyou-stat-code">
                  {thankYouModal.code}
                </strong>
              </div>
              <div>
                <span className="thankyou-stat-label">ESTIMATED REWARD</span>
                <strong className="thankyou-stat-reward">
                  +{thankYouModal.points.toLocaleString()} Pts (
                  {thankYouModal.egpValue} EGP)
                </strong>
              </div>
            </div>

            <button
              type="button"
              className="thankyou-home-btn"
              onClick={() => {
                setThankYouModal(null);
                navigate("/");
              }}
            >
              Back to Home
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default Pickup;
