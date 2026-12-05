import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Header from "../Components/Header";
import "../Styles/Rewards.css";

const POINTS_PER_EGP = 10;
const API_BASE = "http://localhost:5000/api";

function Rewards() {
  const navigate = useNavigate();
  const [rewards, setRewards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [sortBy, setSortBy] = useState("default");
  const [searchQuery, setSearchQuery] = useState("");
  const [user, setUser] = useState(null);

  const [confirmModalReward, setConfirmModalReward] = useState(null);
  const [isRedeeming, setIsRedeeming] = useState(false);
  const [voucherModalData, setVoucherModalData] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [statusNotice, setStatusNotice] = useState(null);

  useEffect(() => {
    const storedUser = localStorage.getItem("user");
    const token = localStorage.getItem("authToken");

    if (storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch {
        setUser(null);
      }
    }

    if (token) {
      fetch(`${API_BASE}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((fresh) => {
          if (fresh) {
            setUser(fresh);
            localStorage.setItem("user", JSON.stringify(fresh));
          }
        })
        .catch(() => {});
    }

    fetchRewards();
  }, []);

  const fetchRewards = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/rewards`);
      const data = await response.json();
      if (response.ok && Array.isArray(data)) {
        setRewards(data);
      }
    } catch (err) {
      console.error("Failed to load rewards:", err);
    } finally {
      setLoading(false);
    }
  };

  const openRedeemConfirmation = (reward) => {
    setStatusNotice(null);
    const token = localStorage.getItem("authToken");
    if (!token || !user) {
      setStatusNotice({
        type: "warning",
        title: "Login Required",
        text: "Please log in first to redeem your EcoPoints!",
        actionLabel: "Go to Login",
        onAction: () => navigate("/login"),
      });
      return;
    }

    const currentBalance = Number(user.points || 0);
    if (currentBalance < Number(reward.points)) {
      setStatusNotice({
        type: "error",
        title: "Insufficient EcoPoints",
        text: `You need ${(reward.points - currentBalance).toLocaleString()} more Pts to redeem ${reward.alt}. Schedule a pickup to earn more points!`,
        actionLabel: "Earn More Points",
        onAction: () => navigate("/pickup"),
      });
      return;
    }

    setConfirmModalReward(reward);
  };

  const executeRedeem = async () => {
    if (!confirmModalReward) return;

    const token = localStorage.getItem("authToken");
    if (!token) {
      navigate("/login");
      return;
    }

    setIsRedeeming(true);
    try {
      const response = await fetch(
        `${API_BASE}/rewards/${confirmModalReward.id}/redeem`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      const data = await response.json();
      if (!response.ok) {
        setConfirmModalReward(null);
        setStatusNotice({
          type: "error",
          title: "Redemption Failed",
          text: data.message || "Failed to redeem reward.",
        });
        return;
      }

      const updatedUser = { ...user, points: data.remainingPoints };
      setUser(updatedUser);
      localStorage.setItem("user", JSON.stringify(updatedUser));
      window.dispatchEvent(new Event("userUpdated"));

      setVoucherModalData({
        brandName: confirmModalReward.alt,
        brandLogo: confirmModalReward.logo,
        category: confirmModalReward.category,
        pointsSpent: confirmModalReward.points,
        voucherCode: data.voucherCode,
        remainingPoints: data.remainingPoints,
        message: data.message || "Your discount voucher is ready to use!",
      });
      setCopiedCode(false);
      setConfirmModalReward(null);
    } catch (err) {
      console.error("Redeem request failed:", err);
      setConfirmModalReward(null);
      setStatusNotice({
        type: "error",
        title: "Connection Error",
        text: "Cannot connect to server. Please make sure the backend is running.",
      });
    } finally {
      setIsRedeeming(false);
    }
  };

  const handleCopyVoucherCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      const tempInput = document.createElement("input");
      tempInput.value = code;
      document.body.appendChild(tempInput);
      tempInput.select();
      document.execCommand("copy");
      document.body.removeChild(tempInput);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    }
  };

  const filteredRewards = rewards
    .filter((item) => {
      const matchesCat =
        selectedCategory === "All" || item.category === selectedCategory;
      const matchesSearch = item.alt
        .toLowerCase()
        .includes(searchQuery.toLowerCase());
      return matchesCat && matchesSearch;
    })
    .sort((a, b) => {
      if (sortBy === "low") return a.points - b.points;
      if (sortBy === "high") return b.points - a.points;
      return 0;
    });

  const userBalance = Number(user?.points || 0);
  const balanceInEgp = Number((userBalance / POINTS_PER_EGP).toFixed(2));

  return (
    <div className="rewards-page-container">
      <Header />

      <div className="rewards-content-wrapper">
        <h1 className="headerTitle">
          <span className="brandName">ECOCYCLE</span>{" "}
          <span className="portalText">REWARDS PORTAL</span>
        </h1>

        {user && (
          <div className="balance-banner-wrap">
            <div className="balance-pill">
              <i className="bi bi-wallet2"></i>
              <span>
                Your Current Balance:{" "}
                <strong>{userBalance.toLocaleString()} EcoPoints</strong> (=
                {balanceInEgp} EGP)
              </span>
            </div>
          </div>
        )}

        {statusNotice && (
          <div className={`status-notice-box ${statusNotice.type}`}>
            <div className="status-notice-info">
              <i
                className={`bi ${
                  statusNotice.type === "error"
                    ? "bi-exclamation-octagon-fill"
                    : "bi-info-circle-fill"
                }`}
              ></i>
              <div>
                <strong className="status-notice-title">
                  {statusNotice.title}
                </strong>
                <span className="status-notice-text">{statusNotice.text}</span>
              </div>
            </div>

            <div className="status-notice-actions">
              {statusNotice.actionLabel && (
                <button
                  type="button"
                  className="notice-action-btn"
                  onClick={statusNotice.onAction}
                >
                  {statusNotice.actionLabel}
                </button>
              )}
              <button
                type="button"
                className="notice-close-btn"
                onClick={() => setStatusNotice(null)}
              >
                ×
              </button>
            </div>
          </div>
        )}

        <div className="heroGrid">
          <div className="heroCard">
            <div className="heroImageContainer">
              <img
                src="/images/DISCOUNT.png"
                alt="Partner Discounts"
                className="heroImage"
              />
            </div>
            <h3 className="cardTitle">EXCLUSIVE DISCOUNTS</h3>
            <p className="cardDescription">
              Convert your earned EcoPoints into instant discount vouchers at
              leading cafes and restaurants.
            </p>
          </div>

          <div className="heroCard">
            <div className="heroImageContainer">
              <img
                src="/images/How.png"
                alt="Earn Points"
                className="heroImage"
              />
            </div>
            <h3 className="cardTitle">RECYCLE & EARN</h3>
            <p className="cardDescription">
              Every bottle, can, and cardboard box you recycle adds real points
              directly to your wallet.
            </p>
          </div>

          <div className="heroCard">
            <div className="heroImageContainer">
              <img
                src="/images/Ecocycle.png"
                alt="Green Partners"
                className="heroImage"
              />
            </div>
            <h3 className="cardTitle">SUSTAINABLE PARTNERS</h3>
            <p className="cardDescription">
              Shop from eco-conscious brands supporting a cleaner environment
              across Egypt.
            </p>
          </div>
        </div>

        <div className="filterBar">
          <div className="filterLeft">
            <span className="filterLabel">FILTER BY:</span>
            <select
              className="selectDropdown"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
            >
              <option value="All">All Categories</option>
              <option value="Cafe">Cafe</option>
              <option value="Restaurant">Restaurant</option>
              <option value="Sports">Sports</option>
              <option value="Electronics">Electronics</option>
              <option value="Supermarket">Supermarket</option>
            </select>

            <select
              className="selectDropdown"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
            >
              <option value="default">Sort by Points</option>
              <option value="low">Lowest Points First</option>
              <option value="high">Highest Points First</option>
            </select>
          </div>

          <input
            type="text"
            className="searchInput"
            placeholder="Search partner brand..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        {loading ? (
          <p className="rewards-empty-msg">Loading available rewards...</p>
        ) : filteredRewards.length === 0 ? (
          <p className="rewards-empty-msg">
            No rewards found matching your criteria.
          </p>
        ) : (
          <div className="rewardsGrid">
            {filteredRewards.map((item) => {
              const canAfford = !user || userBalance >= Number(item.points);
              return (
                <div className="rewardCard" key={item.id}>
                  <div className="partnerLogoContainer">
                    <img
                      src={item.logo}
                      alt={item.alt}
                      className="partnerLogo"
                    />
                  </div>
                  <div className="partner-title">{item.alt}</div>
                  <div className="pointsText">
                    {Number(item.points).toLocaleString()} PTS
                  </div>
                  <button
                    type="button"
                    className={`redeemButton ${canAfford ? "" : "insufficient"}`}
                    onClick={() => openRedeemConfirmation(item)}
                  >
                    {canAfford ? "REDEEM" : "NEED MORE PTS"}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {confirmModalReward && (
        <div
          className="rewards-modal-overlay"
          onClick={() => !isRedeeming && setConfirmModalReward(null)}
        >
          <div
            className="confirm-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="confirm-logo-box">
              <img src={confirmModalReward.logo} alt={confirmModalReward.alt} />
            </div>

            <span className="confirm-tag-pill">CONFIRM REWARD REDEMPTION</span>

            <h2>{confirmModalReward.alt}</h2>

            <p className="confirm-modal-desc">
              Redeem{" "}
              <strong>
                {Number(confirmModalReward.points).toLocaleString()} EcoPoints
              </strong>{" "}
              to generate an instant discount voucher code?
            </p>

            <div className="confirm-balance-box">
              <div className="balance-col-left">
                <span className="balance-col-label">CURRENT BALANCE</span>
                <strong className="balance-val-dark">
                  {userBalance.toLocaleString()} Pts
                </strong>
              </div>
              <div className="balance-col-right">
                <span className="balance-col-label">AFTER REDEMPTION</span>
                <strong className="balance-val-green">
                  {Math.max(
                    0,
                    userBalance - Number(confirmModalReward.points),
                  ).toLocaleString()}{" "}
                  Pts
                </strong>
              </div>
            </div>

            <div className="confirm-actions-row">
              <button
                type="button"
                className="confirm-cancel-btn"
                disabled={isRedeeming}
                onClick={() => setConfirmModalReward(null)}
              >
                Cancel
              </button>

              <button
                type="button"
                className="confirm-submit-btn"
                disabled={isRedeeming}
                onClick={executeRedeem}
              >
                {isRedeeming ? "Generating Code..." : "Confirm & Get Code"}
              </button>
            </div>
          </div>
        </div>
      )}

      {voucherModalData && (
        <div
          className="rewards-modal-overlay"
          onClick={() => setVoucherModalData(null)}
        >
          <div
            className="voucher-ticket-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="voucher-ticket-top">
              <button
                type="button"
                className="voucher-close-btn"
                onClick={() => setVoucherModalData(null)}
              >
                ×
              </button>

              <div className="voucher-icon-circle">
                <i className="bi bi-ticket-perforated-fill"></i>
              </div>

              <span className="voucher-official-tag">
                ECOCYCLE OFFICIAL REWARD VOUCHER
              </span>

              <h2>{voucherModalData.brandName}</h2>
              <p>{voucherModalData.message}</p>
            </div>

            <div className="voucher-perforation-row">
              <div className="perforation-notch-left" />
              <div className="perforation-dashed-line" />
              <div className="perforation-notch-right" />
            </div>

            <div className="voucher-ticket-body">
              <span className="voucher-code-caption">
                YOUR VOUCHER PROMO CODE
              </span>

              <div className="voucher-code-box">
                <span className="voucher-code-text">
                  {voucherModalData.voucherCode}
                </span>

                <button
                  type="button"
                  className={`copy-code-btn ${copiedCode ? "copied" : ""}`}
                  onClick={() =>
                    handleCopyVoucherCode(voucherModalData.voucherCode)
                  }
                >
                  <i
                    className={`bi ${
                      copiedCode ? "bi-check-lg" : "bi-clipboard"
                    }`}
                  ></i>
                  {copiedCode ? "Copied!" : "Copy Code"}
                </button>
              </div>

              <div className="voucher-stats-box">
                <div>
                  <span className="voucher-stat-caption">REDEEMED</span>
                  <strong className="voucher-stat-spent">
                    -{Number(voucherModalData.pointsSpent).toLocaleString()} Pts
                  </strong>
                </div>

                <div className="voucher-stats-divider" />

                <div>
                  <span className="voucher-stat-caption">
                    REMAINING BALANCE
                  </span>
                  <strong className="voucher-stat-remaining">
                    {Number(voucherModalData.remainingPoints).toLocaleString()}{" "}
                    Pts
                  </strong>
                </div>
              </div>

              <button
                type="button"
                className="voucher-done-btn"
                onClick={() => setVoucherModalData(null)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Rewards;
