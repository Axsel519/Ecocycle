import React, { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Header from "../Components/Header";
import "../Styles/Scan.css";

const AI_API_URL = "http://localhost:8001/predict";

const RECYCLABLE_CLASSES = [
  {
    pickupId: "plastic",
    type: "Plastic Bottle (PET)",
    category: "Plastic",
    unitLabel: "piece",
    unitPriceEgp: 0.2,
    pointsPerUnit: 2,
    tip: "Empty liquids, crush the bottle to save space, and keep the cap on.",
  },
  {
    pickupId: "cans",
    type: "Aluminum Soda Can",
    category: "Metal & Cans",
    unitLabel: "can",
    unitPriceEgp: 0.25,
    pointsPerUnit: 2.5,
    tip: "Rinse briefly with water and avoid crushing if barcode scanning is needed.",
  },
  {
    pickupId: "Cardboard",
    type: "Corrugated Cardboard Box",
    category: "Cardboard",
    unitLabel: "kg",
    unitPriceEgp: 1.2,
    pointsPerUnit: 12,
    tip: "Flatten boxes completely and keep them away from water or food grease.",
  },
  {
    pickupId: "paper",
    type: "Office & Notebook Paper",
    category: "Paper",
    unitLabel: "sheet",
    unitPriceEgp: 0.02,
    pointsPerUnit: 0.2,
    tip: "Bundle dry sheets together; remove plastic covers or metal spirals.",
  },
];

const mapPredictedClassToRecyclable = (data) => {
  const candidates = [
    data?.predicted_class,
    ...(Array.isArray(data?.top_predictions)
      ? data.top_predictions.map((p) => p?.class_name)
      : []),
  ]
    .filter(Boolean)
    .map((c) => String(c).toLowerCase().trim());

  for (const label of candidates) {
    if (label === "plastic") {
      return RECYCLABLE_CLASSES.find((c) => c.pickupId === "plastic");
    }
    if (label === "metal" || label === "cans" || label === "can") {
      return RECYCLABLE_CLASSES.find((c) => c.pickupId === "cans");
    }
    if (label === "cardboard") {
      return RECYCLABLE_CLASSES.find((c) => c.pickupId === "Cardboard");
    }
    if (label === "paper") {
      return RECYCLABLE_CLASSES.find((c) => c.pickupId === "paper");
    }
  }

  return null;
};

const Scan = () => {
  const [selectedItems, setSelectedItems] = useState([]); // [{ id, file, previewUrl }]
  const [isDragging, setIsDragging] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [detectedItems, setDetectedItems] = useState([]); // Grouped classification results
  const [scanHistory, setScanHistory] = useState([]);
  const [errorMsg, setErrorMsg] = useState("");

  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const selectedItemsRef = useRef([]);
  const navigate = useNavigate();

  selectedItemsRef.current = selectedItems;

  useEffect(() => {
    return () => {
      selectedItemsRef.current.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
    };
  }, []);

  const processSelectedFiles = (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const validFiles = files.filter(
      (file) => file && file.type.startsWith("image/"),
    );

    if (validFiles.length === 0) {
      setErrorMsg("Please select valid image files (PNG, JPG, or WEBP).");
      return;
    }

    if (validFiles.length < files.length) {
      setErrorMsg(
        "Some non-image files were skipped. Only PNG, JPG, and WEBP are supported.",
      );
    } else {
      setErrorMsg("");
    }

    const newEntries = validFiles.map((file, idx) => ({
      id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
      file,
      previewUrl: URL.createObjectURL(file),
    }));

    setSelectedItems((prev) => [...prev, ...newEntries]);
    setDetectedItems([]);
  };

  const handleImageChange = (e) => {
    processSelectedFiles(e.target.files);
    e.target.value = "";
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    processSelectedFiles(e.dataTransfer.files);
  };

  const handleRemoveImage = (idToRemove) => {
    if (isScanning) return;
    setSelectedItems((prev) => {
      const target = prev.find((item) => item.id === idToRemove);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== idToRemove);
    });
    setDetectedItems([]);
  };

  const classifySingleImageWithAI = async (imageFile) => {
    const formData = new FormData();
    formData.append("file", imageFile);

    let response;
    try {
      response = await fetch(AI_API_URL, {
        method: "POST",
        body: formData,
      });
    } catch {
      throw new Error(
        "Cannot connect to EcoCycle AI Server (Port 8000). Please make sure Uvicorn is running.",
      );
    }

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(
        errData.detail || `AI Server returned status ${response.status}`,
      );
    }

    const data = await response.json();
    const matchedClass = mapPredictedClassToRecyclable(data);

    if (!matchedClass) {
      throw new Error(
        `Detected "${data.predicted_class}" — only Plastic, Metal/Cans, Cardboard, and Paper are accepted for pickup.`,
      );
    }

    const confValue =
      typeof data.confidence === "number"
        ? data.confidence <= 1
          ? Math.round(data.confidence * 100)
          : Math.round(data.confidence)
        : 95;

    return {
      ...matchedClass,
      confidenceNum: confValue,
    };
  };

  const handleStartScan = async () => {
    if (selectedItems.length === 0 || isScanning) return;

    setIsScanning(true);
    setDetectedItems([]);
    setErrorMsg("");

    try {
      const grouped = {};
      const newHistoryEntries = [];
      const timeFormatted = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });

      for (const entry of selectedItems) {
        const result = await classifySingleImageWithAI(entry.file);
        const key = result.pickupId;

        if (grouped[key]) {
          grouped[key].quantity += 1;
          grouped[key].confidenceNum = Math.max(
            grouped[key].confidenceNum,
            result.confidenceNum,
          );
        } else {
          grouped[key] = {
            ...result,
            quantity: 1,
          };
        }

        newHistoryEntries.push({
          id: `${Date.now()}-${Math.random()}`,
          type: result.type,
          category: result.category,
          confidence: `${result.confidenceNum}%`,
          pointsPerUnit: result.pointsPerUnit,
          time: timeFormatted,
        });
      }

      setDetectedItems(Object.values(grouped));
      setScanHistory((prev) =>
        [...newHistoryEntries.reverse(), ...prev].slice(0, 5),
      );
    } catch (error) {
      console.error("AI Scan Error:", error);
      setErrorMsg(
        error.message || "Failed to analyze images. Please try again.",
      );
    } finally {
      setIsScanning(false);
    }
  };

  const handleReset = () => {
    selectedItems.forEach((item) => {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    });
    setSelectedItems([]);
    setDetectedItems([]);
    setIsScanning(false);
    setErrorMsg("");
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  };

  const updateDetectedQuantity = (pickupId, delta) => {
    setDetectedItems((prev) =>
      prev.map((item) =>
        item.pickupId === pickupId
          ? { ...item, quantity: Math.max(1, item.quantity + delta) }
          : item,
      ),
    );
  };

  const removeDetectedItem = (pickupId) => {
    setDetectedItems((prev) =>
      prev.filter((item) => item.pickupId !== pickupId),
    );
  };

  const totalEstimatedPoints =
    Math.round(
      detectedItems.reduce(
        (sum, item) => sum + item.pointsPerUnit * item.quantity,
        0,
      ) * 100,
    ) / 100;

  const totalEstimatedEgp = Number(
    detectedItems
      .reduce((sum, item) => sum + item.unitPriceEgp * item.quantity, 0)
      .toFixed(3),
  );

  const handlePickupRequest = () => {
    if (detectedItems.length === 0) {
      navigate("/pickup");
      return;
    }

    const itemsMap = {};
    const summaryParts = [];

    detectedItems.forEach((item) => {
      itemsMap[item.pickupId] = (itemsMap[item.pickupId] || 0) + item.quantity;
      summaryParts.push(`${item.quantity}x ${item.category}`);
    });

    const first = detectedItems[0];

    navigate("/pickup", {
      state: {
        scannedItem: {
          id: first.pickupId,
          label: summaryParts.join(", "),
          quantity: first.quantity,
          items: itemsMap,
          estimatedPoints: totalEstimatedPoints,
        },
      },
    });
  };

  return (
    <div className="scan-page-container">
      <Header />

      <main className="scan-content-wrapper">
        <div className="scan-header-text">
          <h1 className="scan-title">
            <span className="green-text">AI</span> WASTE SCANNER
          </h1>
          <p className="scan-subtitle">
            Upload or capture one or multiple photos of your recyclable items.
            Our AI classifies each material and calculates your EcoPoints (10
            Pts = 1 EGP).
          </p>
        </div>

        {errorMsg && (
          <div className="scan-error-alert">
            <span className="scan-error-info">
              <i className="bi bi-exclamation-circle-fill"></i>
              <span>{errorMsg}</span>
            </span>
            <button
              type="button"
              className="scan-error-close"
              onClick={() => setErrorMsg("")}
            >
              ×
            </button>
          </div>
        )}

        <div className="scan-main-grid">
          <div
            className="scan-card"
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
          >
            <input
              type="file"
              accept="image/*"
              multiple
              ref={fileInputRef}
              onChange={handleImageChange}
              className="hidden-file-input"
              id="file-upload-input"
            />
            <input
              type="file"
              accept="image/*"
              capture="environment"
              ref={cameraInputRef}
              onChange={handleImageChange}
              className="hidden-file-input"
              id="camera-capture-input"
            />

            {selectedItems.length === 0 ? (
              <div className="dropzone-wrapper">
                <label
                  htmlFor="file-upload-input"
                  className={`upload-dropzone ${isDragging ? "dragging" : ""}`}
                >
                  <div className="upload-icon-wrapper">
                    <i className="bi bi-cloud-arrow-up-fill"></i>
                  </div>
                  <h3>Drag & Drop or Upload Items</h3>
                  <p>Select one or multiple images from your device</p>
                  <span className="supported-formats">
                    Multi-image PNG, JPG, WEBP supported
                  </span>
                </label>

                <button
                  type="button"
                  className="camera-capture-btn"
                  onClick={() => cameraInputRef.current?.click()}
                >
                  <i className="bi bi-camera-fill"></i> Open Device Camera
                </button>
              </div>
            ) : (
              <div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "12px",
                    gap: "8px",
                    flexWrap: "wrap",
                  }}
                >
                  <strong style={{ fontSize: "0.95rem", color: "#0f172a" }}>
                    Selected Photos ({selectedItems.length})
                  </strong>

                  {!isScanning && (
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        style={{
                          padding: "6px 12px",
                          borderRadius: "8px",
                          border: "1px solid #006847",
                          background: "#ecfdf5",
                          color: "#006847",
                          fontWeight: 700,
                          fontSize: "0.82rem",
                          cursor: "pointer",
                        }}
                      >
                        <i className="bi bi-plus-lg"></i> Add Photos
                      </button>

                      <button
                        type="button"
                        onClick={() => cameraInputRef.current?.click()}
                        title="Capture another photo"
                        style={{
                          padding: "6px 10px",
                          borderRadius: "8px",
                          border: "1px solid #cbd5e1",
                          background: "#fff",
                          color: "#006847",
                          fontWeight: 700,
                          fontSize: "0.82rem",
                          cursor: "pointer",
                        }}
                      >
                        <i className="bi bi-camera-fill"></i>
                      </button>
                    </div>
                  )}
                </div>

                <div
                  className="preview-container"
                  style={{ position: "relative", padding: "12px" }}
                >
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        selectedItems.length === 1
                          ? "1fr"
                          : "repeat(auto-fill, minmax(130px, 1fr))",
                      gap: "10px",
                      width: "100%",
                    }}
                  >
                    {selectedItems.map((item, idx) => (
                      <div
                        key={item.id}
                        style={{
                          position: "relative",
                          borderRadius: "10px",
                          overflow: "hidden",
                          border: "1px solid #e2e8f0",
                          background: "#f8fafc",
                          height:
                            selectedItems.length === 1 ? "260px" : "130px",
                        }}
                      >
                        <img
                          src={item.previewUrl}
                          alt={`Uploaded item ${idx + 1}`}
                          className="preview-image"
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: "contain",
                          }}
                        />

                        <span
                          style={{
                            position: "absolute",
                            bottom: "6px",
                            left: "6px",
                            background: "rgba(15, 23, 42, 0.7)",
                            color: "#fff",
                            fontSize: "0.72rem",
                            fontWeight: 700,
                            padding: "2px 7px",
                            borderRadius: "6px",
                          }}
                        >
                          #{idx + 1}
                        </span>

                        {!isScanning && (
                          <button
                            type="button"
                            onClick={() => handleRemoveImage(item.id)}
                            aria-label="Remove photo"
                            style={{
                              position: "absolute",
                              top: "6px",
                              right: "6px",
                              width: "24px",
                              height: "24px",
                              borderRadius: "50%",
                              border: "none",
                              background: "rgba(15, 23, 42, 0.75)",
                              color: "#fff",
                              fontWeight: 700,
                              cursor: "pointer",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {isScanning && (
                    <div className="scan-overlay">
                      <div className="scanner-line"></div>
                      <p className="scanning-text">
                        AI Analyzing {selectedItems.length} Photo(s)...
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {selectedItems.length > 0 && (
              <div className="scan-actions">
                {detectedItems.length === 0 && !isScanning && (
                  <button
                    type="button"
                    className="scan-btn"
                    onClick={handleStartScan}
                  >
                    <i className="bi bi-cpu"></i>{" "}
                    {selectedItems.length > 1
                      ? `CLASSIFY ALL (${selectedItems.length} PHOTOS)`
                      : "CLASSIFY WITH AI"}
                  </button>
                )}

                <button
                  type="button"
                  className="reset-btn"
                  onClick={handleReset}
                  disabled={isScanning}
                >
                  Clear All Photos
                </button>
              </div>
            )}
          </div>

          <div className="scan-card">
            <h2 className="result-card-title">Classification Results</h2>

            {selectedItems.length === 0 && detectedItems.length === 0 && (
              <div className="empty-state">
                <i className="bi bi-qr-code-scan empty-icon"></i>
                <p>
                  Upload or capture one or more photos on the left to identify
                  material types and calculate earned EcoPoints.
                </p>
              </div>
            )}

            {isScanning && (
              <div className="loading-state">
                <div className="scan-spinner" role="status"></div>
                <p>Running computer vision model & calculating rewards...</p>
              </div>
            )}

            {detectedItems.length > 0 && !isScanning && (
              <div className="result-details">
                {detectedItems.map((item) => (
                  <div
                    key={item.pickupId}
                    style={{
                      padding: "14px",
                      borderRadius: "12px",
                      border: "1px solid #e2e8f0",
                      background: "#f8fafc",
                      marginBottom: "12px",
                    }}
                  >
                    <div className="result-badge-row">
                      <span className="category-badge">{item.category}</span>
                      <span className="confidence-text">
                        AI Confidence: <strong>{item.confidenceNum}%</strong>
                      </span>
                      {detectedItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeDetectedItem(item.pickupId)}
                          title="Remove item"
                          style={{
                            marginLeft: "auto",
                            background: "transparent",
                            border: "none",
                            color: "#e11d48",
                            cursor: "pointer",
                            fontSize: "0.95rem",
                          }}
                        >
                          <i className="bi bi-trash"></i>
                        </button>
                      )}
                    </div>

                    <h3
                      className="detected-item-name"
                      style={{ fontSize: "1.1rem", marginTop: "6px" }}
                    >
                      {item.type}
                    </h3>

                    <div
                      className="quantity-selector-card"
                      style={{ marginTop: "10px", marginBottom: "8px" }}
                    >
                      <div>
                        <span className="quantity-label-title">
                          Quantity ({item.unitLabel}s)
                        </span>
                        <small className="quantity-rate-note">
                          Rate: {item.pointsPerUnit} Pts ({item.unitPriceEgp}{" "}
                          EGP) / {item.unitLabel}
                        </small>
                      </div>

                      <div className="quantity-controls">
                        <button
                          type="button"
                          className="qty-step-btn"
                          onClick={() =>
                            updateDetectedQuantity(item.pickupId, -1)
                          }
                        >
                          -
                        </button>
                        <span className="qty-count-display">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          className="qty-step-btn plus"
                          onClick={() =>
                            updateDetectedQuantity(item.pickupId, 1)
                          }
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <p className="guidance-text" style={{ marginBottom: 0 }}>
                      <i className="bi bi-info-circle-fill"></i>
                      <span>{item.tip}</span>
                    </p>
                  </div>
                ))}

                <div className="points-reward-box">
                  <div className="reward-icon">
                    <i className="bi bi-gift-fill"></i>
                  </div>
                  <div>
                    <span className="reward-label">
                      Total Estimated Reward (10 Pts = 1 EGP)
                    </span>
                    <h4 className="reward-points">
                      +{totalEstimatedPoints.toLocaleString()} EcoPoints (
                      {totalEstimatedEgp} EGP)
                    </h4>
                  </div>
                </div>

                <button
                  type="button"
                  className="claim-btn"
                  onClick={handlePickupRequest}
                >
                  {detectedItems.length > 1
                    ? `SCHEDULE PICKUP WITH ALL (${detectedItems.length} TYPES)`
                    : "SCHEDULE PICKUP WITH THIS ITEM"}
                </button>
              </div>
            )}

            {scanHistory.length > 0 && !isScanning && (
              <div className="session-history-box">
                <span className="session-history-title">
                  Recent Session Scans
                </span>
                <div className="session-history-list">
                  {scanHistory.map((item) => (
                    <div key={item.id} className="session-history-item">
                      <span className="history-item-name">
                        {item.type} ({item.confidence})
                      </span>
                      <span className="history-item-meta">
                        +{item.pointsPerUnit} Pts/unit • {item.time}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default Scan;
