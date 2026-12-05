import { useState, useEffect, useRef } from "react";
import { NavLink, useNavigate, useLocation } from "react-router-dom";
import "../Styles/Header.css";

const API_BASE = "http://localhost:5000/api";

function Header() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [user, setUser] = useState(null);
  const [isUpdatingAvatar, setIsUpdatingAvatar] = useState(false);

  const dropdownRef = useRef(null);
  const fileInputRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  const syncUser = () => {
    const stored = localStorage.getItem("user");
    const token = localStorage.getItem("authToken");

    if (stored) {
      try {
        setUser(JSON.parse(stored));
      } catch {
        setUser(null);
      }
    } else {
      setUser(null);
    }

    if (token) {
      fetch(`${API_BASE}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((freshUser) => {
          if (freshUser && typeof freshUser.points === "number") {
            setUser(freshUser);
            localStorage.setItem("user", JSON.stringify(freshUser));
          }
        })
        .catch(() => {});
    }
  };

  useEffect(() => {
    syncUser();

    const handleUserChange = () => {
      const stored = localStorage.getItem("user");
      if (stored) {
        try {
          setUser(JSON.parse(stored));
        } catch {}
      }
      syncUser();
    };

    const timer = setInterval(syncUser, 5000);
    window.addEventListener("focus", syncUser);
    window.addEventListener("userUpdated", handleUserChange);
    window.addEventListener("storage", handleUserChange);

    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", syncUser);
      window.removeEventListener("userUpdated", handleUserChange);
      window.removeEventListener("storage", handleUserChange);
    };
  }, [location]);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const toggleMenu = () => setIsMenuOpen((prev) => !prev);

  const closeAllMenus = () => {
    setIsMenuOpen(false);
    setIsDropdownOpen(false);
  };

  const toggleDropdown = () => {
    const next = !isDropdownOpen;
    setIsDropdownOpen(next);
    if (next) syncUser();
  };

  const handleLogout = () => {
    localStorage.removeItem("authToken");
    localStorage.removeItem("user");
    setUser(null);
    closeAllMenus();
    navigate("/login");
  };

  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    setIsUpdatingAvatar(true);
    const reader = new FileReader();

    reader.onloadend = async () => {
      const base64Image = reader.result;
      try {
        const res = await fetch(`${API_BASE}/auth/update-avatar`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: user.id || user._id,
            avatarUrl: base64Image,
          }),
        });

        const data = await res.json();
        if (res.ok) {
          const updatedUser = { ...user, avatarUrl: base64Image };
          setUser(updatedUser);
          localStorage.setItem("user", JSON.stringify(updatedUser));
          window.dispatchEvent(new Event("userUpdated"));
          alert("Profile photo updated successfully!");
        } else {
          alert(data.message || "Failed to update photo");
        }
      } catch (err) {
        console.error("Avatar update failed:", err);
        alert("Failed to connect to server to update photo");
      } finally {
        setIsUpdatingAvatar(false);
      }
    };

    reader.readAsDataURL(file);
  };

  const displayName =
    user?.firstName && user?.lastName
      ? `${user.firstName.trim()} ${user.lastName.trim()}`
      : user?.name || "User";

  const avatarInitial = user?.firstName
    ? user.firstName.charAt(0).toUpperCase()
    : user?.name
      ? user.name.charAt(0).toUpperCase()
      : "U";

  return (
    <header className="header">
      <div className="header-container">
        <div
          className="logo-container"
          onClick={() => {
            closeAllMenus();
            navigate("/");
          }}
        >
          <div className="logo-icon">
            <img
              src="/images/Ecocycle.png"
              alt="EcoCycle Logo"
              className="logo-image"
            />
          </div>
          <span className="logo-text">
            Eco<span className="logo-text-bold">Cycle</span>
          </span>
        </div>

        <button
          type="button"
          className="menu-toggle-btn"
          onClick={toggleMenu}
          aria-label="Toggle Navigation"
        >
          <i className="bi bi-text-left"></i>
        </button>

        <div className={`nav-content-wrapper ${isMenuOpen ? "open" : ""}`}>
          <nav className="nav-links">
            <NavLink to="/" onClick={closeAllMenus}>
              Home
            </NavLink>
            <NavLink to="/how-it-works" onClick={closeAllMenus}>
              How It Works
            </NavLink>
            <NavLink to="/rewards" onClick={closeAllMenus}>
              Rewards
            </NavLink>

            {user && (user.role === "admin" || user.role === "company") && (
              <NavLink to="/corporate" onClick={closeAllMenus}>
                Corporate
              </NavLink>
            )}

            {user && (user.role === "admin" || user.role === "delivery") && (
              <NavLink to="/delivery" onClick={closeAllMenus}>
                Delivery
              </NavLink>
            )}

            {user && user.role === "admin" && (
              <NavLink to="/dashboard" onClick={closeAllMenus}>
                Dashboard
              </NavLink>
            )}
          </nav>

          <div className="auth-section">
            {user ? (
              <div className="profile-dropdown-container" ref={dropdownRef}>
                <div className="profile-trigger" onClick={toggleDropdown}>
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={displayName}
                      className="profile-avatar-sm"
                    />
                  ) : (
                    <div className="profile-avatar-fallback-sm">
                      {avatarInitial}
                    </div>
                  )}

                  <span className="profile-trigger-name">{displayName}</span>

                  <i
                    className={`bi bi-chevron-${isDropdownOpen ? "up" : "down"} profile-chevron`}
                  ></i>
                </div>

                {isDropdownOpen && (
                  <div className="profile-menu-dropdown">
                    <div className="dropdown-user-header">
                      {user.avatarUrl ? (
                        <img
                          src={user.avatarUrl}
                          alt="Avatar"
                          className="profile-avatar-lg"
                        />
                      ) : (
                        <div className="profile-avatar-fallback-lg">
                          {avatarInitial}
                        </div>
                      )}

                      <div className="dropdown-user-details">
                        <h4>{displayName}</h4>
                        <p>{user.email}</p>
                      </div>
                    </div>

                    <div className="dropdown-points-card">
                      <div>
                        <span className="points-label">MY ECOPOINTS</span>
                        <strong className="points-amount">
                          {Number(user.points ?? 0).toLocaleString()} Pts
                        </strong>
                      </div>
                      <button
                        type="button"
                        className="wallet-details-btn"
                        onClick={() => {
                          closeAllMenus();
                          navigate("/my-wallet");
                        }}
                      >
                        Details
                      </button>
                    </div>

                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleAvatarChange}
                      accept="image/*"
                      className="hidden-file-input"
                    />
                    <button
                      type="button"
                      className="dropdown-action-btn"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isUpdatingAvatar}
                    >
                      <i className="bi bi-camera-fill"></i>
                      <span>
                        {isUpdatingAvatar
                          ? "Updating..."
                          : "Change Profile Photo"}
                      </span>
                    </button>

                    <button
                      type="button"
                      className="dropdown-logout-btn"
                      onClick={handleLogout}
                    >
                      <i className="bi bi-box-arrow-right"></i>
                      <span>Logout</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <NavLink to="/login" className="login-bt" onClick={closeAllMenus}>
                <i className="bi bi-person-circle"></i> Login
              </NavLink>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

export default Header;
