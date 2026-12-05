import React, { useState, useEffect, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  MapContainer,
  TileLayer,
  Marker,
  useMapEvents,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import Header from "../Components/Header";
import "../Styles/Corporate.css";

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

const POINTS_PER_EGP = 10;
const API_BASE = "http://localhost:5000/api";

const WASTE_CATEGORIES = [
  {
    id: "plastic",
    name: "Plastic Waste",
    icon: "bi bi-droplet",
    pricePerKg: 18,
    co2Factor: 2.5,
  },
  {
    id: "paper",
    name: "Paper & Cardboard",
    icon: "bi bi-file-earmark-text",
    pricePerKg: 10,
    co2Factor: 1.8,
  },
  {
    id: "glass",
    name: "Glass Bottles",
    icon: "bi bi-cup-straw",
    pricePerKg: 8,
    co2Factor: 0.8,
  },
  {
    id: "cans",
    name: "Metal & Cans",
    icon: "bi bi-box-seam",
    pricePerKg: 45,
    co2Factor: 3.2,
  },
];

function MapRecenter({ position }) {
  const map = useMap();
  useEffect(() => {
    if (position) {
      map.flyTo(position, 17, { duration: 1.2 });
    }
  }, [position, map]);
  return null;
}

function LocationPickerMarker({ position, onLocationSelect }) {
  useMapEvents({
    click(e) {
      onLocationSelect(e.latlng.lat, e.latlng.lng);
    },
  });

  if (!position) return null;

  return (
    <Marker
      position={position}
      draggable={true}
      eventHandlers={{
        dragend: (e) => {
          const { lat, lng } = e.target.getLatLng();
          onLocationSelect(lat, lng);
        },
      }}
    />
  );
}

function Corporate() {
  const navigate = useNavigate();
  const [companyName, setCompanyName] = useState("");
  const [companyAddress, setCompanyAddress] = useState("");
  const [availablePoints, setAvailablePoints] = useState(0);
  const [usePointsDiscount, setUsePointsDiscount] = useState(false);

  const [coords, setCoords] = useState(null);
  const [mapStyle, setMapStyle] = useState("street");
  const [isLocating, setIsLocating] = useState(false);
  const [isAuthorized, setIsAuthorized] = useState(false);

  const [suggestions, setSuggestions] = useState([]);
  const [isSearchingAddress, setIsSearchingAddress] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const searchBoxRef = useRef(null);
  const skipNextSearchRef = useRef(false);

  const [selectedMaterials, setSelectedMaterials] = useState({
    plastic: 0,
    paper: 0,
    glass: 0,
    cans: 0,
    electronics: 0,
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastOrderSummary, setLastOrderSummary] = useState(null);
  const [showThankYouModal, setShowThankYouModal] = useState(false);
  const [showCertificate, setShowCertificate] = useState(false);

  const serialNumber = useMemo(
    () => `ECO-${Math.floor(100000 + Math.random() * 900000)}`,
    [showCertificate],
  );

  useEffect(() => {
    const storedUser = localStorage.getItem("user");
    const token = localStorage.getItem("authToken");

    if (!storedUser || !token) {
      navigate("/login");
      return;
    }

    try {
      const parsed = JSON.parse(storedUser);
      if (parsed.role !== "admin" && parsed.role !== "company") {
        navigate("/");
        return;
      }

      setIsAuthorized(true);
      setCompanyName(parsed.companyName || parsed.name || "");
      setAvailablePoints(Number(parsed.points || 0));

      fetch(`${API_BASE}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((fresh) => {
          if (fresh && typeof fresh.points === "number") {
            setAvailablePoints(fresh.points);
            localStorage.setItem("user", JSON.stringify(fresh));
          }
        })
        .catch(() => {});
    } catch (err) {
      console.error("Failed to read user session:", err);
      navigate("/login");
    }
  }, [navigate]);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false;
      return;
    }

    const query = companyAddress.trim();
    if (query.length < 2) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearchingAddress(true);
      try {
        const [photonRes, nominatimRes] = await Promise.all([
          fetch(
            `https://photon.komoot.io/api/?q=${encodeURIComponent(
              query,
            )}&lat=30.0444&lon=31.2357&limit=6`,
            { signal: controller.signal },
          )
            .then((r) => (r.ok ? r.json() : { features: [] }))
            .catch(() => ({ features: [] })),
          fetch(
            `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
              query,
            )}&countrycodes=eg&addressdetails=1&limit=6&accept-language=ar,en`,
            { signal: controller.signal },
          )
            .then((r) => (r.ok ? r.json() : []))
            .catch(() => []),
        ]);

        const merged = [];
        const seen = new Set();

        if (Array.isArray(photonRes.features)) {
          photonRes.features.forEach((feat, idx) => {
            const props = feat.properties || {};
            const [lon, lat] = feat.geometry?.coordinates || [];
            if (!lat || !lon) return;
            if (lat < 22 || lat > 31.8 || lon < 24.5 || lon > 37.0) return;

            const key = `${lat.toFixed(4)},${lon.toFixed(4)}`;
            if (seen.has(key)) return;
            seen.add(key);

            const title = props.name || props.street || "";
            const subParts = [
              props.street && props.street !== title ? props.street : null,
              props.district || props.suburb,
              props.city || props.state,
            ].filter(Boolean);

            const fullLabel = [title, ...subParts].filter(Boolean).join("، ");
            if (!fullLabel) return;

            merged.push({
              id: `ph-${idx}-${key}`,
              title: title || subParts[0] || query,
              subtitle: subParts.join("، "),
              fullLabel,
              lat,
              lon,
            });
          });
        }

        if (Array.isArray(nominatimRes)) {
          nominatimRes.forEach((item) => {
            const lat = parseFloat(item.lat);
            const lon = parseFloat(item.lon);
            const key = `${lat.toFixed(4)},${lon.toFixed(4)}`;
            if (seen.has(key)) return;
            seen.add(key);

            const parts =
              item.display_name.split("،").length > 1
                ? item.display_name.split("،")
                : item.display_name.split(",");

            merged.push({
              id: `nm-${item.place_id}`,
              title: parts[0]?.trim() || item.display_name,
              subtitle: parts.slice(1, 4).join("، ").trim(),
              fullLabel: item.display_name,
              lat,
              lon,
            });
          });
        }

        setSuggestions(merged.slice(0, 7));
        setShowSuggestions(merged.length > 0);
      } catch (err) {
        if (err.name !== "AbortError") {
          console.error("Address search failed:", err);
        }
      } finally {
        setIsSearchingAddress(false);
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [companyAddress]);

  const selectSuggestion = (place) => {
    skipNextSearchRef.current = true;
    setCompanyAddress(place.fullLabel);
    setCoords([place.lat, place.lon]);
    setShowSuggestions(false);
    setSuggestions([]);
  };

  const fetchAddressFromCoords = async (lat, lng) => {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&accept-language=ar,en`,
      );
      const data = await res.json();
      if (data?.display_name) {
        skipNextSearchRef.current = true;
        setCompanyAddress(data.display_name);
      }
    } catch (err) {
      console.error("Reverse geocode failed:", err);
    }
  };

  const handleMapSelect = (lat, lng) => {
    setCoords([lat, lng]);
    setShowSuggestions(false);
    fetchAddressFromCoords(lat, lng);
  };

  const detectCurrentLocation = () => {
    if (!navigator.geolocation) {
      alert("Geolocation is not supported by your browser.");
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setCoords([latitude, longitude]);
        setShowSuggestions(false);
        fetchAddressFromCoords(latitude, longitude);
        setIsLocating(false);
      },
      (err) => {
        console.error("GPS Error:", err);
        alert(
          "Unable to detect your location automatically. Please allow Location access in your browser or search for your address.",
        );
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  };

  const clearLocation = () => {
    setCompanyAddress("");
    setCoords(null);
    setSuggestions([]);
    setShowSuggestions(false);
  };

  const handleQuantityChange = (id, value) => {
    const cleanValue = Math.max(0, Number(value));
    setSelectedMaterials((prev) => ({
      ...prev,
      [id]: cleanValue,
    }));
  };

  const summary = useMemo(() => {
    let totalWeight = 0;
    let totalCO2Saved = 0;
    let rawSubtotal = 0;

    WASTE_CATEGORIES.forEach((cat) => {
      const weight = selectedMaterials[cat.id] || 0;
      totalWeight += weight;
      totalCO2Saved += weight * cat.co2Factor;
      rawSubtotal += weight * cat.pricePerKg;
    });

    const subtotalPrice = Number(rawSubtotal.toFixed(2));
    const treesEquivalent = Math.round(totalCO2Saved / 21);
    const earnedPoints = Math.round(subtotalPrice * POINTS_PER_EGP);

    let pointsToUse = 0;
    let discountEGP = 0;

    if (
      usePointsDiscount &&
      availablePoints >= POINTS_PER_EGP &&
      subtotalPrice > 0
    ) {
      const maxBillPoints = Math.floor(subtotalPrice * POINTS_PER_EGP);
      const usable = Math.min(availablePoints, maxBillPoints);
      pointsToUse = Math.floor(usable / POINTS_PER_EGP) * POINTS_PER_EGP;
      discountEGP = pointsToUse / POINTS_PER_EGP;
    }

    const finalPayable = Number(
      Math.max(0, subtotalPrice - discountEGP).toFixed(2),
    );

    return {
      totalWeight,
      totalCO2Saved: totalCO2Saved.toFixed(1),
      treesEquivalent,
      subtotalPrice,
      pointsToUse,
      discountEGP,
      finalPayable,
      earnedPoints,
    };
  }, [selectedMaterials, usePointsDiscount, availablePoints]);

  const handleSubmitOrder = async (e) => {
    e.preventDefault();

    if (!companyName.trim()) {
      alert("Please enter your Company / Organization Name.");
      return;
    }

    if (!coords || !companyAddress.trim()) {
      alert(
        "Please pin your exact company location on the map (via Search, GPS, or clicking the map) before submitting.",
      );
      return;
    }

    if (summary.totalWeight <= 0) {
      alert("Please enter quantities for at least one material (in kg).");
      return;
    }

    const token = localStorage.getItem("authToken");
    if (!token) {
      alert("Session expired. Please login again.");
      navigate("/login");
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await fetch(`${API_BASE}/pickups`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          address: companyAddress.trim(),
          latitude: coords[0],
          longitude: coords[1],
          pickupType: "company",
          items: selectedMaterials,
          totalEstimation: summary.earnedPoints,
          totalPrice: summary.subtotalPrice,
          pointsUsed: summary.pointsToUse,
          discountAmount: summary.discountEGP,
          finalPrice: summary.finalPayable,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        alert(data.message || "Failed to submit corporate pickup request.");
        return;
      }

      if (summary.pointsToUse > 0) {
        const updatedBalance = availablePoints - summary.pointsToUse;
        setAvailablePoints(updatedBalance);
        setUsePointsDiscount(false);
        try {
          const stored = JSON.parse(localStorage.getItem("user") || "{}");
          stored.points = updatedBalance;
          localStorage.setItem("user", JSON.stringify(stored));
          window.dispatchEvent(new Event("userUpdated"));
        } catch {}
      }

      setLastOrderSummary({ ...summary });
      setShowThankYouModal(true);
      setSelectedMaterials({
        plastic: 0,
        paper: 0,
        glass: 0,
        cans: 0,
        electronics: 0,
      });
    } catch (err) {
      console.error("Corporate order error:", err);
      alert("Server connection error.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetPage = () => {
    window.location.reload();
  };

  const printCertificate = () => {
    window.onafterprint = () => {
      window.location.reload();
    };
    window.print();
  };

  if (!isAuthorized) return null;

  const activeSummary = lastOrderSummary || summary;

  return (
    <div className="corporate-page-wrapper">
      <Header />

      <div className="corporate-container">
        <div className="corporate-banner">
          <div className="banner-info">
            <span className="corporate-badge">B2B & ENTERPRISE PORTAL</span>
            <h1>Corporate Sustainability & Bulk Purchasing</h1>
            <p>
              Purchase sorted recyclable materials by the kilogram, redeem your
              EcoPoints for instant invoice discounts (10 Pts = 1 EGP), and earn
              new points on every completed order.
            </p>
          </div>
          <div className="banner-stats-box">
            <div className="b-stat">
              <span className="b-label">Total Weight</span>
              <span className="b-val">{summary.totalWeight} kg</span>
            </div>
            <div className="b-stat highlight">
              <span className="b-label">Net Payable</span>
              <span className="b-val">
                {summary.finalPayable.toLocaleString()} EGP
              </span>
            </div>
          </div>
        </div>

        <div className="company-info-card">
          <div className="company-fields-grid">
            <div className="company-input-group">
              <label className="company-label">
                <i className="bi bi-building"></i>
                Company / Organization Name:
              </label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Enter company name..."
                className="company-input"
              />
            </div>

            <div className="company-input-group" ref={searchBoxRef}>
              <label className="company-label">
                <i className="bi bi-geo-alt-fill"></i>
                Company Delivery Location (Search, GPS, or Click Map):
              </label>

              <div className="location-search-row">
                <div className="search-input-wrapper">
                  <input
                    type="text"
                    value={companyAddress}
                    onFocus={() => {
                      if (suggestions.length > 0) setShowSuggestions(true);
                    }}
                    onChange={(e) => setCompanyAddress(e.target.value)}
                    placeholder="Search for a location..."
                    className={`company-input ${companyAddress ? "has-clear" : ""}`}
                  />

                  {isSearchingAddress ? (
                    <span className="search-status-icon">
                      <i className="bi bi-hourglass-split"></i>
                    </span>
                  ) : (
                    companyAddress && (
                      <button
                        type="button"
                        onClick={clearLocation}
                        title="Clear location"
                        className="clear-location-btn"
                      >
                        ×
                      </button>
                    )
                  )}

                  {showSuggestions && suggestions.length > 0 && (
                    <ul className="address-suggestions-list">
                      {suggestions.map((place) => (
                        <li
                          key={place.id}
                          onClick={() => selectSuggestion(place)}
                          className="suggestion-item"
                        >
                          <i className="bi bi-geo-alt-fill"></i>
                          <div>
                            <div className="suggestion-title">
                              {place.title}
                            </div>
                            {place.subtitle && (
                              <div className="suggestion-subtitle">
                                {place.subtitle}
                              </div>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <button
                  type="button"
                  onClick={detectCurrentLocation}
                  disabled={isLocating}
                  className="gps-detect-btn"
                >
                  <i className="bi bi-crosshair"></i>
                  {isLocating ? "Locating..." : "Use My GPS"}
                </button>
              </div>
            </div>
          </div>

          <div>
            <div className="map-toolbar">
              <span className="map-hint">
                <i className="bi bi-map"></i>
                {coords
                  ? "Drag the pin or click anywhere to adjust the exact entrance:"
                  : "No location pinned yet — search above, click 'Use My GPS', or click on the map:"}
              </span>

              <div className="map-toolbar-actions">
                {coords && (
                  <span className="pinned-coords-badge">
                    ✓ Pinned ({coords[0].toFixed(5)}, {coords[1].toFixed(5)})
                  </span>
                )}

                <div className="map-layer-switch">
                  <button
                    type="button"
                    onClick={() => setMapStyle("street")}
                    className={`map-layer-btn ${mapStyle === "street" ? "active" : ""}`}
                  >
                    Map
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapStyle("satellite")}
                    className={`map-layer-btn ${mapStyle === "satellite" ? "active" : ""}`}
                  >
                    Satellite
                  </button>
                </div>
              </div>
            </div>

            <div className={`corporate-map-frame ${coords ? "pinned" : ""}`}>
              <MapContainer
                center={[26.8206, 30.8025]}
                zoom={6}
                className="leaflet-map-instance"
              >
                {mapStyle === "street" ? (
                  <TileLayer
                    attribution="&copy; OpenStreetMap contributors"
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                ) : (
                  <TileLayer
                    attribution="Tiles &copy; Esri"
                    url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
                  />
                )}
                <MapRecenter position={coords} />
                <LocationPickerMarker
                  position={coords}
                  onLocationSelect={handleMapSelect}
                />
              </MapContainer>
            </div>
          </div>
        </div>

        <div className="corporate-grid">
          <div className="form-card">
            <h2 className="section-title">
              <i className="bi bi-cart-check"></i> Order Recyclable Materials
              (By Kg)
            </h2>

            <form onSubmit={handleSubmitOrder}>
              <div className="materials-list">
                {WASTE_CATEGORIES.map((cat) => {
                  const qty = selectedMaterials[cat.id] || 0;
                  const rowTotal = qty * cat.pricePerKg;
                  const pointsPerKg = cat.pricePerKg * POINTS_PER_EGP;
                  const rowPoints = Math.round(rowTotal * POINTS_PER_EGP);

                  return (
                    <div className="material-item" key={cat.id}>
                      <div className="material-info">
                        <div className="material-icon">
                          <i className={cat.icon}></i>
                        </div>
                        <div>
                          <h4>{cat.name}</h4>
                          <span className="material-rate">
                            {cat.pricePerKg} EGP = +{pointsPerKg} Pts / kg
                          </span>
                          {qty > 0 && (
                            <small className="material-subtotal">
                              Subtotal: {rowTotal.toLocaleString()} EGP (+
                              {rowPoints.toLocaleString()} Pts)
                            </small>
                          )}
                        </div>
                      </div>

                      <div className="quantity-control">
                        <input
                          type="number"
                          min="0"
                          placeholder="0"
                          value={selectedMaterials[cat.id] || ""}
                          onChange={(e) =>
                            handleQuantityChange(cat.id, e.target.value)
                          }
                        />
                        <span className="unit">kg</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="billing-summary-box">
                <div className="billing-row">
                  <span>Subtotal ({summary.totalWeight} kg):</span>
                  <strong>{summary.subtotalPrice.toLocaleString()} EGP</strong>
                </div>

                <div className="points-redeem-box">
                  <div>
                    <label
                      className={`points-redeem-label ${
                        availablePoints < POINTS_PER_EGP ||
                        summary.subtotalPrice <= 0
                          ? "disabled"
                          : ""
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={usePointsDiscount}
                        disabled={
                          availablePoints < POINTS_PER_EGP ||
                          summary.subtotalPrice <= 0
                        }
                        onChange={(e) => setUsePointsDiscount(e.target.checked)}
                      />
                      Redeem EcoPoints for Instant Discount
                    </label>
                    <small className="points-balance-hint">
                      Your Balance: {availablePoints.toLocaleString()} Pts (10
                      Pts = 1 EGP)
                    </small>
                  </div>

                  {usePointsDiscount && summary.discountEGP > 0 && (
                    <span className="discount-badge">
                      -{summary.discountEGP.toLocaleString()} EGP
                    </span>
                  )}
                </div>

                <div className="billing-total-row">
                  <div>
                    <span className="total-due-title">Total Amount Due:</span>
                    <small className="earned-points-hint">
                      + You will earn {summary.earnedPoints.toLocaleString()}{" "}
                      EcoPoints (10 Pts = 1 EGP)
                    </small>
                  </div>
                  <span className="final-payable-amount">
                    {summary.finalPayable.toLocaleString()} EGP
                  </span>
                </div>
              </div>

              <button
                type="submit"
                className="submit-request-btn"
                disabled={isSubmitting}
              >
                <i className="bi bi-check2-circle"></i>
                {isSubmitting
                  ? "Submitting Order..."
                  : `Confirm Order (${summary.finalPayable.toLocaleString()} EGP)`}
              </button>
            </form>
          </div>

          <div className="impact-card">
            <h2 className="section-title">
              <i className="bi bi-globe-americas"></i> Environmental Impact &
              Rewards
            </h2>

            <div className="impact-metrics">
              <div className="metric-box">
                <i className="bi bi-coin"></i>
                <div>
                  <h3>+{summary.earnedPoints.toLocaleString()} Pts</h3>
                  <p>EcoPoints Earned (10 Pts = 1 EGP)</p>
                </div>
              </div>

              <div className="metric-box">
                <i className="bi bi-cloud-check-fill"></i>
                <div>
                  <h3>{summary.totalCO2Saved} kg</h3>
                  <p>CO₂ Emissions Prevented</p>
                </div>
              </div>

              <div className="metric-box">
                <i className="bi bi-tree-fill"></i>
                <div>
                  <h3>{summary.treesEquivalent} Trees</h3>
                  <p>Equivalent Annual Absorption</p>
                </div>
              </div>
            </div>

            <div className="certificate-section">
              <div className="cert-locked-alert">
                <i className="bi bi-lock-fill"></i>
                <p>
                  Confirm a bulk purchase order to unlock your official{" "}
                  <strong>EcoCycle Invoice & ESG Certificate</strong>.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {showThankYouModal && lastOrderSummary && (
        <div className="modal-overlay" onClick={resetPage}>
          <div
            className="thankyou-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={resetPage}
              className="modal-close-circle"
            >
              ×
            </button>

            <div className="thankyou-icon-circle">
              <i className="bi bi-check-circle-fill"></i>
            </div>

            <h2>Thank You for Your Order!</h2>

            <p className="thankyou-modal-desc">
              Your bulk recycling purchase for{" "}
              <strong>{companyName || "your company"}</strong> has been
              submitted and is awaiting Admin approval before dispatch.
            </p>

            <div className="order-mini-summary">
              <div className="summary-col">
                <span>NET PAYABLE</span>
                <strong>
                  {lastOrderSummary.finalPayable.toLocaleString()} EGP
                </strong>
              </div>

              <div className="summary-divider" />

              <div className="summary-col points">
                <span>PENDING POINTS</span>
                <strong>
                  +{lastOrderSummary.earnedPoints.toLocaleString()} Pts
                </strong>
              </div>
            </div>

            <div className="thankyou-actions">
              <button
                type="button"
                onClick={() => {
                  setShowThankYouModal(false);
                  setShowCertificate(true);
                }}
                className="primary-cert-btn"
              >
                <i className="bi bi-file-earmark-arrow-down-fill"></i>
                Download & View Official Certificate
              </button>

              <button
                type="button"
                onClick={resetPage}
                className="secondary-done-btn"
              >
                Done & Start New Order
              </button>
            </div>
          </div>
        </div>
      )}

      {showCertificate && (
        <div className="modal-overlay" onClick={resetPage}>
          <div
            className="certificate-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button type="button" className="close-modal" onClick={resetPage}>
              ×
            </button>

            <div className="official-certificate" id="printable-certificate">
              <div className="cert-border">
                <div className="cert-top">
                  <img
                    src="/images/Ecocycle.png"
                    alt="EcoCycle"
                    className="cert-logo"
                  />
                  <span className="cert-issuer">
                    ECOCYCLE B2B INVOICE & ESG CERTIFICATE
                  </span>
                </div>

                <div className="cert-body">
                  <h1>CERTIFICATE & PURCHASE SUMMARY</h1>
                  <p className="cert-subtitle">
                    SUSTAINABLE PROCUREMENT & CARBON OFFSET RECOGNITION
                  </p>
                  <p className="cert-presented">Issued to</p>
                  <h2 className="company-name">
                    {companyName || "Eco Partner Organization"}
                  </h2>
                  <p className="cert-desc">
                    for purchasing{" "}
                    <strong>{activeSummary.totalWeight} kg</strong> of recycled
                    materials (Total Paid:{" "}
                    <strong>
                      {activeSummary.finalPayable.toLocaleString()} EGP
                    </strong>
                    ), preventing{" "}
                    <strong>{activeSummary.totalCO2Saved} kg of CO₂</strong>{" "}
                    emissions.
                  </p>
                </div>

                <div className="cert-signatures">
                  <div>
                    <span className="sig-line">EcoCycle Operations</span>
                    <small>Authorized Signature</small>
                  </div>
                  <div className="cert-date">
                    <span>Date: {new Date().toLocaleDateString()}</span>
                    <small>Serial: {serialNumber}</small>
                  </div>
                </div>
              </div>
            </div>

            <button
              type="button"
              className="download-btn"
              onClick={printCertificate}
            >
              <i className="bi bi-printer"></i> Print / Save as PDF
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default Corporate;
