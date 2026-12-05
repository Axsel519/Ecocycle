import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Header from "../Components/Header";
import "../Styles/Dashboard.css";

const API_BASE = "http://localhost:5000/api";

function Dashboard() {
  const navigate = useNavigate();
  const [adminUser, setAdminUser] = useState(null);
  const [activeTab, setActiveTab] = useState("pickups");

  const [loadingPickups, setLoadingPickups] = useState(true);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [loadingRewards, setLoadingRewards] = useState(true);
  const [isSavingReward, setIsSavingReward] = useState(false);

  const [pickupRequests, setPickupRequests] = useState([]);
  const [usersList, setUsersList] = useState([]);
  const [rewardsList, setRewardsList] = useState([]);
  const [selectedPickupDetails, setSelectedPickupDetails] = useState(null);

  const [pickupSearchQuery, setPickupSearchQuery] = useState("");
  const [pickupStatusFilter, setPickupStatusFilter] = useState("All");
  const [pickupTypeFilter, setPickupTypeFilter] = useState("All");

  const [userSearchQuery, setUserSearchQuery] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("All");

  const [newReward, setNewReward] = useState({
    alt: "",
    points: "",
    category: "Cafe",
    logo: "",
  });

  const fetchAllPickups = async (tokenParam) => {
    const token = tokenParam || localStorage.getItem("authToken");
    setLoadingPickups(true);
    try {
      const response = await fetch(`${API_BASE}/pickups`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (response.ok && Array.isArray(data)) {
        setPickupRequests(data);
      }
    } catch (err) {
      console.error("Failed to load pickups:", err);
    } finally {
      setLoadingPickups(false);
    }
  };

  const fetchAllUsers = async (tokenParam) => {
    const token = tokenParam || localStorage.getItem("authToken");
    setLoadingUsers(true);
    try {
      const response = await fetch(`${API_BASE}/users`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (response.ok && Array.isArray(data)) {
        setUsersList(data);
      }
    } catch (err) {
      console.error("Failed to load users:", err);
    } finally {
      setLoadingUsers(false);
    }
  };

  const fetchAllRewards = async () => {
    setLoadingRewards(true);
    try {
      const response = await fetch(`${API_BASE}/rewards`);
      const data = await response.json();
      if (response.ok && Array.isArray(data)) {
        setRewardsList(data);
      }
    } catch (err) {
      console.error("Failed to load rewards:", err);
    } finally {
      setLoadingRewards(false);
    }
  };

  useEffect(() => {
    const storedUser = localStorage.getItem("user");
    const token = localStorage.getItem("authToken");

    if (!storedUser || !token) {
      navigate("/login");
      return;
    }

    try {
      const parsedUser = JSON.parse(storedUser);
      if (parsedUser.role !== "admin") {
        navigate("/");
        return;
      }
      setAdminUser(parsedUser);
      fetchAllPickups(token);
      fetchAllUsers(token);
      fetchAllRewards();
    } catch {
      navigate("/login");
    }
  }, [navigate]);

  const handleConfirmPickup = async (id) => {
    const token = localStorage.getItem("authToken");
    try {
      const response = await fetch(`${API_BASE}/pickups/${id}/confirm`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await response.json();
      if (!response.ok) {
        alert(data.message || "Failed to confirm request");
        return;
      }

      setPickupRequests((prev) =>
        prev.map((req) => (req.id === id ? data : req)),
      );
      if (selectedPickupDetails?.id === id) {
        setSelectedPickupDetails(null);
      }
      alert("Request approved! It is now visible to the Delivery team.");
    } catch (err) {
      console.error("Confirm pickup failed:", err);
      alert("Server connection error.");
    }
  };

  const handleStatusChange = async (id, newStatus) => {
    const token = localStorage.getItem("authToken");
    try {
      const response = await fetch(`${API_BASE}/pickups/${id}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: newStatus }),
      });

      const data = await response.json();
      if (!response.ok) {
        alert(data.message || "Failed to update status");
        return;
      }

      setPickupRequests((prev) =>
        prev.map((req) => (req.id === id ? data : req)),
      );
      if (selectedPickupDetails?.id === id) {
        setSelectedPickupDetails(null);
      }
    } catch (err) {
      console.error("Status update failed:", err);
      alert("Server connection error.");
    }
  };

  const handleAdjustPoints = async (userId, amount) => {
    const token = localStorage.getItem("authToken");
    try {
      const response = await fetch(`${API_BASE}/users/${userId}/points`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ amount }),
      });

      const updatedUser = await response.json();
      if (!response.ok) {
        alert(updatedUser.message || "Failed to update points");
        return;
      }

      setUsersList((prev) =>
        prev.map((u) =>
          u.id === userId
            ? {
                ...u,
                ...updatedUser,
                address: updatedUser.address ?? u.address,
                nationalId: updatedUser.nationalId ?? u.nationalId,
                phone: updatedUser.phone ?? u.phone,
              }
            : u,
        ),
      );
    } catch (err) {
      console.error("Points update failed:", err);
      alert("Server connection error.");
    }
  };

  const handleRewardImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = () => {
      setNewReward((prev) => ({ ...prev, logo: reader.result }));
    };
    reader.readAsDataURL(file);
  };

  const handleAddReward = async (e) => {
    e.preventDefault();
    if (!newReward.alt || !newReward.points) {
      alert("Please enter brand name and points.");
      return;
    }
    if (!newReward.logo) {
      alert("Please upload a brand logo image.");
      return;
    }

    const token = localStorage.getItem("authToken");
    setIsSavingReward(true);

    try {
      const response = await fetch(`${API_BASE}/rewards`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          alt: newReward.alt,
          points: Number(newReward.points),
          category: newReward.category,
          logo: newReward.logo,
        }),
      });

      const created = await response.json();
      if (!response.ok) {
        alert(created.message || "Failed to add reward");
        return;
      }

      setRewardsList((prev) => [created, ...prev]);
      setNewReward({ alt: "", points: "", category: "Cafe", logo: "" });
      e.target.reset();
      alert("Reward added to database and published to Rewards page!");
    } catch (err) {
      console.error("Add reward failed:", err);
      alert("Server connection error.");
    } finally {
      setIsSavingReward(false);
    }
  };

  const handleDeleteReward = async (id) => {
    if (!window.confirm("Are you sure you want to delete this reward?")) return;

    const token = localStorage.getItem("authToken");
    try {
      const response = await fetch(`${API_BASE}/rewards/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!response.ok) {
        alert("Failed to delete reward");
        return;
      }

      setRewardsList((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      console.error("Delete reward failed:", err);
      alert("Server connection error.");
    }
  };

  const formatItemsSummary = (itemsObj) => {
    if (!itemsObj) return "No items";
    const entries = Object.entries(itemsObj).filter(([, qty]) => qty > 0);
    if (entries.length === 0) return "No items";
    return entries.map(([key, qty]) => `${qty} ${key}`).join(", ");
  };

  const formatPickupSchedule = (req) => {
    if (!req?.schedule) return "Immediate / Not Scheduled";

    if (typeof req.schedule === "string") {
      return req.schedule;
    }
    if (typeof req.schedule === "object") {
      const parts = [
        req.schedule.date,
        req.schedule.time || req.schedule.slot,
      ].filter(Boolean);
      if (parts.length > 0) return parts.join(" • ");
    }
    return "Immediate / Not Scheduled";
  };

  const filteredPickups = pickupRequests.filter((req) => {
    const matchesStatus =
      pickupStatusFilter === "All" || req.status === pickupStatusFilter;

    const reqType = req.source === "company" ? "company" : "personal";
    const matchesType =
      pickupTypeFilter === "All" || reqType === pickupTypeFilter;

    const query = pickupSearchQuery.trim().toLowerCase();
    if (!query) return matchesStatus && matchesType;

    const matchesSearch =
      req.code?.toLowerCase().includes(query) ||
      req.requesterName?.toLowerCase().includes(query) ||
      req.requesterPhone?.toLowerCase().includes(query) ||
      req.address?.toLowerCase().includes(query);

    return matchesStatus && matchesType && matchesSearch;
  });

  const filteredUsers = usersList.filter((u) => {
    const matchesRole = userRoleFilter === "All" || u.role === userRoleFilter;

    const query = userSearchQuery.trim().toLowerCase();
    if (!query) return matchesRole;

    const matchesSearch =
      u.nationalId?.toLowerCase().includes(query) ||
      u.name?.toLowerCase().includes(query) ||
      u.email?.toLowerCase().includes(query) ||
      u.phone?.toLowerCase().includes(query);

    return matchesRole && matchesSearch;
  });

  const topCouriersList = usersList
    .filter((u) => u.role === "delivery")
    .map((driver) => {
      const driverId = String(driver.id || driver._id);
      const completedTrips = pickupRequests.filter(
        (req) =>
          req.status === "Completed" &&
          String(req.completedBy || "") === driverId,
      ).length;
      return { ...driver, completedTrips };
    })
    .sort((a, b) => (b.points || 0) - (a.points || 0));

  if (!adminUser) return null;

  const awaitingCount = pickupRequests.filter(
    (p) => p.status === "Awaiting Admin",
  ).length;
  const activeDeliveryCount = pickupRequests.filter(
    (p) => p.status === "Pending" || p.status === "In Progress",
  ).length;
  const completedCount = pickupRequests.filter(
    (p) => p.status === "Completed",
  ).length;

  return (
    <div className="dashboard-page-container">
      <Header />

      <div className="dashboard-content-wrapper">
        <div className="welcome-banner">
          <div className="welcome-text">
            <h1>
              Admin Control Panel:{" "}
              <span className="green-text">{adminUser.name}</span>
            </h1>
            <p>
              Approve incoming pickup requests, manage real users & EcoPoints,
              and configure the Rewards Store.
            </p>
          </div>
          <button
            type="button"
            className="quick-action-btn"
            onClick={() => {
              fetchAllPickups();
              fetchAllUsers();
              fetchAllRewards();
            }}
          >
            <i className="bi bi-arrow-clockwise"></i>
            Refresh All Data
          </button>
        </div>

        <div className="admin-nav-tabs">
          <button
            type="button"
            className={`admin-tab-btn ${activeTab === "pickups" ? "active" : ""}`}
            onClick={() => setActiveTab("pickups")}
          >
            <i className="bi bi-truck"></i> Pickup Requests (
            {pickupRequests.length})
          </button>
          <button
            type="button"
            className={`admin-tab-btn ${activeTab === "users" ? "active" : ""}`}
            onClick={() => setActiveTab("users")}
          >
            <i className="bi bi-people-fill"></i> Users & Points (
            {usersList.length})
          </button>
          <button
            type="button"
            className={`admin-tab-btn ${activeTab === "rewards" ? "active" : ""}`}
            onClick={() => setActiveTab("rewards")}
          >
            <i className="bi bi-gift-fill"></i> Manage Rewards (
            {rewardsList.length})
          </button>
          <button
            type="button"
            className={`admin-tab-btn ${activeTab === "leaderboard" ? "active" : ""}`}
            onClick={() => setActiveTab("leaderboard")}
          >
            <i className="bi bi-trophy-fill trophy-icon"></i> Top Couriers
            Leaderboard ({topCouriersList.length})
          </button>
        </div>

        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-icon amber">
              <i className="bi bi-hourglass-split"></i>
            </div>
            <div className="stat-info">
              <h3>Awaiting Approval</h3>
              <p className="stat-value">{awaitingCount} Requests</p>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon sky">
              <i className="bi bi-bicycle"></i>
            </div>
            <div className="stat-info">
              <h3>With Delivery Team</h3>
              <p className="stat-value">{activeDeliveryCount} Active</p>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon">
              <i className="bi bi-check2-circle"></i>
            </div>
            <div className="stat-info">
              <h3>Completed Pickups</h3>
              <p className="stat-value">{completedCount} Done</p>
            </div>
          </div>
        </div>

        {activeTab === "pickups" && (
          <div className="dashboard-card full-width">
            <div className="card-header">
              <h2>
                Pickup Requests & Delivery Tracking ({filteredPickups.length})
              </h2>

              <div className="filter-toolbar">
                <div className="search-box-wrap">
                  <input
                    type="text"
                    className={`form-input search-input-pickups ${pickupSearchQuery ? "has-clear" : ""}`}
                    placeholder="Search by Code, Name, Phone, Address..."
                    value={pickupSearchQuery}
                    onChange={(e) => setPickupSearchQuery(e.target.value)}
                  />
                  {pickupSearchQuery && (
                    <button
                      type="button"
                      className="clear-search-btn"
                      onClick={() => setPickupSearchQuery("")}
                    >
                      ×
                    </button>
                  )}
                </div>

                <select
                  className="filter-select"
                  value={pickupTypeFilter}
                  onChange={(e) => setPickupTypeFilter(e.target.value)}
                >
                  <option value="All">All Types</option>
                  <option value="personal">Personal</option>
                  <option value="company">Company</option>
                </select>

                <select
                  className="filter-select"
                  value={pickupStatusFilter}
                  onChange={(e) => setPickupStatusFilter(e.target.value)}
                >
                  <option value="All">All Statuses</option>
                  <option value="Awaiting Admin">Awaiting Admin</option>
                  <option value="Pending">Pending (Delivery)</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>
            </div>

            <div className="table-responsive">
              <table className="activity-table">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Requester</th>
                    <th>Type</th>
                    <th>Materials</th>
                    <th>Address</th>
                    <th>Status</th>
                    <th>Admin Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingPickups ? (
                    <tr>
                      <td colSpan="7" className="table-empty-cell">
                        Loading requests from database...
                      </td>
                    </tr>
                  ) : filteredPickups.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="table-empty-cell">
                        No pickup requests match your filter.
                      </td>
                    </tr>
                  ) : (
                    filteredPickups.map((req) => (
                      <tr key={req.id}>
                        <td className="fw-bold">{req.code}</td>
                        <td>
                          <div className="fw-bold">{req.requesterName}</div>
                          <small className="text-muted">
                            {req.requesterPhone}
                          </small>
                        </td>
                        <td>
                          <span
                            className={`role-badge ${
                              req.source === "company" ? "company" : "user"
                            }`}
                          >
                            {req.source === "company" ? "COMPANY" : "PERSONAL"}
                          </span>
                        </td>
                        <td>{formatItemsSummary(req.items)}</td>
                        <td className="text-muted">{req.address}</td>
                        <td>
                          <span
                            className={`status-badge ${req.status
                              .toLowerCase()
                              .replace(/\s+/g, "-")}`}
                          >
                            {req.status}
                          </span>
                        </td>
                        <td>
                          <div className="pickup-actions-stack">
                            <button
                              type="button"
                              className="small-btn details-btn"
                              onClick={() => setSelectedPickupDetails(req)}
                            >
                              <i className="bi bi-eye-fill"></i>
                              Details
                            </button>

                            {req.status === "Awaiting Admin" ? (
                              <div className="pickup-decision-row">
                                <button
                                  type="button"
                                  className="small-btn add-pts approve-btn"
                                  onClick={() => handleConfirmPickup(req.id)}
                                >
                                  ✓ Approve & Dispatch
                                </button>
                                <button
                                  type="button"
                                  className="small-btn disable-btn"
                                  onClick={() =>
                                    handleStatusChange(req.id, "Cancelled")
                                  }
                                >
                                  Reject
                                </button>
                              </div>
                            ) : (
                              <select
                                className="table-action-select"
                                value={req.status}
                                onChange={(e) =>
                                  handleStatusChange(req.id, e.target.value)
                                }
                              >
                                <option value="Pending">
                                  Pending (Sent to Delivery)
                                </option>
                                <option value="In Progress">
                                  In Progress (Driver En Route)
                                </option>
                                <option value="Completed">Completed</option>
                                <option value="Cancelled">Cancelled</option>
                              </select>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "users" && (
          <div className="dashboard-card full-width">
            <div className="card-header">
              <h2>Registered Users & EcoPoints ({filteredUsers.length})</h2>

              <div className="filter-toolbar">
                <div className="search-box-wrap">
                  <input
                    type="text"
                    className={`form-input search-input-users ${userSearchQuery ? "has-clear" : ""}`}
                    placeholder="Search by National ID, Name, Phone, Email..."
                    value={userSearchQuery}
                    onChange={(e) => setUserSearchQuery(e.target.value)}
                  />
                  {userSearchQuery && (
                    <button
                      type="button"
                      className="clear-search-btn"
                      onClick={() => setUserSearchQuery("")}
                    >
                      ×
                    </button>
                  )}
                </div>

                <select
                  className="filter-select"
                  value={userRoleFilter}
                  onChange={(e) => setUserRoleFilter(e.target.value)}
                >
                  <option value="All">All Roles</option>
                  <option value="user">Personal (User)</option>
                  <option value="company">Company</option>
                  <option value="delivery">Delivery</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>

            <div className="table-responsive">
              <table className="activity-table">
                <thead>
                  <tr>
                    <th>User & Address</th>
                    <th>National ID</th>
                    <th>Contact</th>
                    <th>Role</th>
                    <th>EcoPoints</th>
                    <th>Points Control</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingUsers ? (
                    <tr>
                      <td colSpan="6" className="table-empty-cell">
                        Loading registered users from database...
                      </td>
                    </tr>
                  ) : filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="table-empty-cell">
                        No users match your search or filter.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => (
                      <tr key={u.id}>
                        <td>
                          <div className="fw-bold">{u.name}</div>
                          <small className="text-muted">
                            <i className="bi bi-geo-alt address-icon"></i>
                            {u.address || "-"}
                          </small>
                        </td>
                        <td className="national-id-cell">
                          {u.nationalId || "-"}
                        </td>
                        <td>
                          <div>{u.phone || "-"}</div>
                          <small className="text-muted">{u.email}</small>
                        </td>
                        <td>
                          <span
                            className={`role-badge ${
                              u.role === "delivery" ? "courier" : u.role
                            }`}
                          >
                            {u.role.toUpperCase()}
                          </span>
                        </td>
                        <td className="points-plus">
                          {u.points.toLocaleString()} Pts
                        </td>
                        <td>
                          <div className="points-action-group">
                            <button
                              type="button"
                              className="small-btn add-pts"
                              onClick={() => handleAdjustPoints(u.id, 100)}
                            >
                              +100 Pts
                            </button>
                            <button
                              type="button"
                              className="small-btn disable-btn"
                              onClick={() => handleAdjustPoints(u.id, -100)}
                            >
                              -100 Pts
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "rewards" && (
          <div className="dashboard-main-grid">
            <div className="dashboard-card">
              <div className="card-header">
                <h2>Add New Partner Reward</h2>
              </div>
              <form className="reward-form" onSubmit={handleAddReward}>
                <div className="input-group">
                  <label>Brand / Partner Name</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g., Costa Coffee"
                    value={newReward.alt}
                    onChange={(e) =>
                      setNewReward({ ...newReward, alt: e.target.value })
                    }
                    required
                  />
                </div>

                <div className="input-group">
                  <label>Required Points</label>
                  <input
                    type="number"
                    className="form-input"
                    placeholder="e.g., 1500"
                    value={newReward.points}
                    onChange={(e) =>
                      setNewReward({ ...newReward, points: e.target.value })
                    }
                    required
                  />
                </div>

                <div className="input-group">
                  <label>Category</label>
                  <select
                    className="form-input"
                    value={newReward.category}
                    onChange={(e) =>
                      setNewReward({ ...newReward, category: e.target.value })
                    }
                  >
                    <option value="Cafe">Cafe</option>
                    <option value="Restaurant">Restaurant</option>
                    <option value="Sports">Sports</option>
                    <option value="Electronics">Electronics</option>
                    <option value="Supermarket">Supermarket</option>
                  </select>
                </div>

                <div className="input-group">
                  <label>Brand Logo Image</label>
                  <input
                    type="file"
                    accept="image/*"
                    className="form-input"
                    onChange={handleRewardImageUpload}
                    required={!newReward.logo}
                  />
                  {newReward.logo && (
                    <div className="reward-preview-box">
                      <img src={newReward.logo} alt="Preview" />
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  className="quick-action-btn"
                  disabled={isSavingReward}
                >
                  {isSavingReward ? "Uploading..." : "+ Add Reward to Store"}
                </button>
              </form>
            </div>

            <div className="dashboard-card">
              <div className="card-header">
                <h2>Active Store Rewards ({rewardsList.length})</h2>
              </div>
              <div className="table-responsive">
                <table className="activity-table">
                  <thead>
                    <tr>
                      <th>Logo</th>
                      <th>Brand</th>
                      <th>Category</th>
                      <th>Cost</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingRewards ? (
                      <tr>
                        <td colSpan="5" className="table-empty-cell">
                          Loading rewards...
                        </td>
                      </tr>
                    ) : rewardsList.length === 0 ? (
                      <tr>
                        <td colSpan="5" className="table-empty-cell">
                          No rewards added yet. Add one from the form!
                        </td>
                      </tr>
                    ) : (
                      rewardsList.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <img
                              src={item.logo}
                              alt={item.alt}
                              className="reward-thumb-img"
                            />
                          </td>
                          <td className="fw-bold">{item.alt}</td>
                          <td className="text-muted">{item.category}</td>
                          <td className="points-plus">{item.points} Pts</td>
                          <td>
                            <button
                              type="button"
                              className="small-btn disable-btn"
                              onClick={() => handleDeleteReward(item.id)}
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === "leaderboard" && (
          <div className="dashboard-card full-width">
            <div className="card-header">
              <h2>
                <i className="bi bi-trophy-fill trophy-icon"></i>
                Top Couriers Leaderboard ({topCouriersList.length})
              </h2>
              <span className="header-subtext">
                Ranked by Driver EcoPoints & Completed Pickups
              </span>
            </div>

            <div className="table-responsive">
              <table className="activity-table">
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Courier Name</th>
                    <th>Contact</th>
                    <th>Completed Pickups</th>
                    <th>Driver EcoPoints</th>
                    <th>Bonus Reward</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingUsers ? (
                    <tr>
                      <td colSpan="6" className="table-empty-cell">
                        Loading couriers leaderboard...
                      </td>
                    </tr>
                  ) : topCouriersList.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="table-empty-cell">
                        No delivery couriers registered yet.
                      </td>
                    </tr>
                  ) : (
                    topCouriersList.map((driver, index) => {
                      const medal =
                        index === 0
                          ? "🥇"
                          : index === 1
                            ? "🥈"
                            : index === 2
                              ? "🥉"
                              : `#${index + 1}`;
                      return (
                        <tr
                          key={driver.id}
                          className={index === 0 ? "top-courier-row" : ""}
                        >
                          <td className="rank-cell">{medal}</td>
                          <td>
                            <div className="fw-bold">{driver.name}</div>
                            <small className="text-muted">
                              {driver.address || "Courier Team"}
                            </small>
                          </td>
                          <td>
                            <div>{driver.phone || "-"}</div>
                            <small className="text-muted">{driver.email}</small>
                          </td>
                          <td>
                            <span className="status-badge completed">
                              {driver.completedTrips} Pickups
                            </span>
                          </td>
                          <td className="points-plus">
                            {(driver.points || 0).toLocaleString()} Pts
                          </td>
                          <td>
                            <button
                              type="button"
                              className="small-btn add-pts"
                              onClick={() => handleAdjustPoints(driver.id, 100)}
                            >
                              +100 Bonus Pts
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {selectedPickupDetails && (
        <div
          className="admin-modal-overlay"
          onClick={() => setSelectedPickupDetails(null)}
        >
          <div
            className="admin-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="admin-modal-header">
              <div>
                <span className="modal-order-tag">
                  {selectedPickupDetails.code} •{" "}
                  {selectedPickupDetails.source === "company"
                    ? "COMPANY ORDER"
                    : "PERSONAL PICKUP"}
                </span>
                <h3>Pickup Request Details</h3>
              </div>

              <button
                type="button"
                className="modal-close-icon"
                onClick={() => setSelectedPickupDetails(null)}
              >
                ×
              </button>
            </div>

            <div className="modal-schedule-banner">
              <i className="bi bi-calendar-check-fill"></i>
              <div>
                <span className="schedule-caption">
                  Preferred Pickup Date & Time
                </span>
                <strong className="schedule-value">
                  {formatPickupSchedule(selectedPickupDetails)}
                </strong>
              </div>
            </div>

            <div className="modal-details-grid">
              <div className="detail-tile">
                <span className="detail-tile-label">Requester Name</span>
                <div className="detail-tile-value">
                  {selectedPickupDetails.requesterName}
                </div>
              </div>

              <div className="detail-tile">
                <span className="detail-tile-label">Phone Number</span>
                <div className="detail-tile-value">
                  {selectedPickupDetails.requesterPhone || "-"}
                </div>
              </div>

              <div className="detail-tile span-full">
                <span className="detail-tile-label">Pickup Address</span>
                <div className="detail-tile-value regular">
                  {selectedPickupDetails.address}
                </div>
                {selectedPickupDetails.latitude &&
                  selectedPickupDetails.longitude && (
                    <a
                      href={`https://www.google.com/maps?q=${selectedPickupDetails.latitude},${selectedPickupDetails.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="map-pin-link"
                    >
                      <i className="bi bi-geo-alt-fill"></i> Open Exact Pin on
                      Google Maps ↗
                    </a>
                  )}
              </div>

              <div className="detail-tile span-full">
                <span className="detail-tile-label">
                  Materials & Quantities
                </span>
                <div className="detail-tile-value">
                  {formatItemsSummary(selectedPickupDetails.items)}
                </div>
              </div>

              <div className="detail-tile">
                <span className="detail-tile-label">Estimated EcoPoints</span>
                <div className="detail-tile-value green">
                  +{selectedPickupDetails.totalEstimation || 0} Pts
                </div>
              </div>

              <div className="detail-tile">
                <span className="detail-tile-label">Submitted At</span>
                <div className="detail-tile-value regular">
                  {selectedPickupDetails.createdAt
                    ? new Date(selectedPickupDetails.createdAt).toLocaleString(
                        "en-GB",
                        {
                          day: "2-digit",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        },
                      )
                    : "-"}
                </div>
              </div>

              {selectedPickupDetails.source === "company" && (
                <div className="corporate-billing-tile">
                  <div>
                    <span className="corp-bill-label">
                      Corporate Net Payable (Discount:{" "}
                      {selectedPickupDetails.discountAmount || 0} EGP)
                    </span>
                    <div className="corp-bill-amount">
                      {(selectedPickupDetails.finalPrice || 0).toLocaleString()}{" "}
                      EGP
                    </div>
                  </div>
                  <span className="corp-bill-points">
                    Points Used: {selectedPickupDetails.pointsUsed || 0} Pts
                  </span>
                </div>
              )}
            </div>

            <div className="admin-modal-footer">
              <button
                type="button"
                className="modal-secondary-btn"
                onClick={() => setSelectedPickupDetails(null)}
              >
                Close
              </button>

              {selectedPickupDetails.status === "Awaiting Admin" && (
                <>
                  <button
                    type="button"
                    className="small-btn disable-btn modal-action-btn"
                    onClick={() =>
                      handleStatusChange(selectedPickupDetails.id, "Cancelled")
                    }
                  >
                    ✕ Reject Order
                  </button>
                  <button
                    type="button"
                    className="small-btn add-pts modal-action-btn"
                    onClick={() =>
                      handleConfirmPickup(selectedPickupDetails.id)
                    }
                  >
                    ✓ Approve & Dispatch
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Dashboard;
