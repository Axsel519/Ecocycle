import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Header from "../Components/Header";
import "../Styles/MyWallet.css";

const API_BASE = "http://localhost:5000/api";

function MyWallet() {
  const navigate = useNavigate();
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem("user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [myOrders, setMyOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("authToken");
    if (!token) {
      navigate("/login");
      return;
    }

    const loadWalletData = async () => {
      try {
        const [profileRes, pickupsRes] = await Promise.all([
          fetch(`${API_BASE}/auth/me`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch(`${API_BASE}/pickups`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);

        if (profileRes.ok) {
          const profileData = await profileRes.json();
          if (profileData) {
            setUser(profileData);
            localStorage.setItem("user", JSON.stringify(profileData));
            window.dispatchEvent(new Event("userUpdated"));
          }
        }

        if (pickupsRes.ok) {
          const pickupsData = await pickupsRes.json();
          setMyOrders(Array.isArray(pickupsData) ? pickupsData : []);
        }
      } catch (err) {
        console.error("Failed to load wallet data:", err);
      } finally {
        setLoading(false);
      }
    };

    loadWalletData();
  }, [navigate]);

  const pendingPoints = myOrders
    .filter((o) => o.status !== "Completed" && o.status !== "Cancelled")
    .reduce((sum, o) => sum + (o.totalEstimation || 0), 0);

  const completedCount = myOrders.filter(
    (o) => o.status === "Completed",
  ).length;

  const formatItems = (itemsObj) => {
    if (!itemsObj) return "-";
    return Object.entries(itemsObj)
      .filter(([, qty]) => qty > 0)
      .map(([key, qty]) => `${qty} ${key}`)
      .join(", ");
  };

  if (loading && !user) {
    return (
      <div className="wallet-page-container">
        <Header />
        <div className="wallet-content-wrapper wallet-loading-state">
          <p>Loading your EcoPoints wallet...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="wallet-page-container">
      <Header />

      <div className="wallet-content-wrapper">
        <div className="wallet-banner">
          <div className="wallet-banner-text">
            <h1>
              My EcoPoints Wallet:{" "}
              <span className="wallet-green-text">{user?.name}</span>
            </h1>
            <p>
              Track your earned recycling points, pending pickup rewards, and
              order history.
            </p>
          </div>
          <div className="wallet-banner-actions">
            <button
              type="button"
              className="wallet-action-btn"
              onClick={() => navigate("/scan")}
            >
              + New Pickup
            </button>
            <button
              type="button"
              className="wallet-action-btn dark"
              onClick={() => navigate("/rewards")}
            >
              Redeem Rewards
            </button>
          </div>
        </div>

        <div className="wallet-stats-grid">
          <div className="wallet-stat-card">
            <div className="wallet-stat-icon">
              <i className="bi bi-coin"></i>
            </div>
            <div className="wallet-stat-info">
              <h3>Available EcoPoints</h3>
              <p className="wallet-stat-value green">
                {Number(user?.points ?? 0).toLocaleString()} Pts
              </p>
            </div>
          </div>

          <div className="wallet-stat-card">
            <div className="wallet-stat-icon amber">
              <i className="bi bi-hourglass-split"></i>
            </div>
            <div className="wallet-stat-info">
              <h3>Pending Pickup Points</h3>
              <p className="wallet-stat-value">
                +{pendingPoints.toLocaleString()} Pts
              </p>
            </div>
          </div>

          <div className="wallet-stat-card">
            <div className="wallet-stat-icon sky">
              <i className="bi bi-recycle"></i>
            </div>
            <div className="wallet-stat-info">
              <h3>Completed Pickups</h3>
              <p className="wallet-stat-value">{completedCount} Orders</p>
            </div>
          </div>
        </div>

        <div className="wallet-history-card">
          <div className="wallet-card-header">
            <h2>My Recycling Orders & Points History</h2>
          </div>

          <div className="wallet-table-responsive">
            <table className="wallet-activity-table">
              <thead>
                <tr>
                  <th>Order Code</th>
                  <th>Recycled Materials</th>
                  <th>Address</th>
                  <th>Status</th>
                  <th>Points</th>
                </tr>
              </thead>
              <tbody>
                {myOrders.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="wallet-empty-cell">
                      You haven't submitted any pickup requests yet. Start
                      recycling to earn EcoPoints!
                    </td>
                  </tr>
                ) : (
                  myOrders.map((order) => (
                    <tr key={order.id}>
                      <td className="wallet-fw-bold">{order.code}</td>
                      <td>{formatItems(order.items)}</td>
                      <td className="wallet-text-muted">{order.address}</td>
                      <td>
                        <span
                          className={`wallet-status-badge ${order.status
                            .toLowerCase()
                            .replace(/\s+/g, "-")}`}
                        >
                          {order.status}
                        </span>
                      </td>
                      <td
                        className={
                          order.status === "Completed"
                            ? "wallet-points-plus"
                            : "wallet-text-muted"
                        }
                      >
                        {order.status === "Completed"
                          ? `+${order.totalEstimation} Pts (Credited)`
                          : `+${order.totalEstimation} Pts (Pending)`}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

export default MyWallet;
