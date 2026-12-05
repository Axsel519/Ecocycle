import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import Header from "../Components/Header";
import "../Styles/Create-Account.css";

const REGISTER_API = "http://localhost:5000/api/auth/register";

const getPasswordChecks = (password) => ({
  minLength: password.length >= 8,
  hasUpper: /[A-Z]/.test(password),
  hasLower: /[a-z]/.test(password),
  hasNumber: /\d/.test(password),
  hasSpecial: /[!@#$%^&*(),.?":{}|<>_\-\\[\]/~`+=;]/.test(password),
});

function CreateAccount() {
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    nationalId: "",
    registrationType: "personal",
    address: "",
    phone: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const [avatarPreview, setAvatarPreview] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const passwordChecks = getPasswordChecks(formData.password);
  const isStrongPassword = Object.values(passwordChecks).every(Boolean);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleNationalIdChange = (e) => {
    const digitsOnly = e.target.value.replace(/\D/g, "");
    setFormData((prev) => ({
      ...prev,
      nationalId: digitsOnly,
    }));
  };

  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = () => {
      setAvatarPreview(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const validateForm = () => {
    if (!formData.firstName.trim() || !formData.lastName.trim()) {
      return "Please enter your first and last name.";
    }
    if (formData.nationalId.length !== 14) {
      return "National ID must be exactly 14 digits.";
    }
    if (!formData.registrationType) {
      return "Please select your registration type.";
    }
    if (!formData.address.trim()) {
      return "Please enter your address.";
    }
    if (!formData.phone.trim()) {
      return "Please enter your phone number.";
    }
    if (!formData.email.trim()) {
      return "Please enter a valid email address.";
    }
    if (!isStrongPassword) {
      return "Password must be at least 8 characters and include uppercase, lowercase, a number, and a special character.";
    }
    if (formData.password !== formData.confirmPassword) {
      return "Passwords do not match! Please check and try again.";
    }
    return "";
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch(REGISTER_API, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          firstName: formData.firstName,
          lastName: formData.lastName,
          nationalId: formData.nationalId,
          registrationType: formData.registrationType,
          address: formData.address,
          phone: formData.phone,
          email: formData.email,
          password: formData.password,
          avatarUrl: avatarPreview || "",
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        const message = Array.isArray(data.message)
          ? data.message.join(", ")
          : data.message;
        setError(message || "Failed to create account.");
        return;
      }

      if (data.token) {
        localStorage.setItem("authToken", data.token);
      }
      if (data.user) {
        localStorage.setItem("user", JSON.stringify(data.user));
      }

      alert("Account created successfully! Welcome to EcoCycle.");

      if (data.user?.role === "company") {
        navigate("/corporate");
      } else if (data.user?.role === "delivery") {
        navigate("/delivery");
      } else {
        navigate("/");
      }
    } catch (err) {
      console.error("Registration failed:", err);
      setError(
        "Cannot connect to server. Please make sure the backend is running.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="page-wrapper">
      <Header />

      <div className="register-container">
        <form className="register-form" onSubmit={handleSubmit}>
          <h2 className="form-title">CREATE ACCOUNT</h2>

          <div className="avatar-section">
            <label htmlFor="avatar-upload" className="avatar-upload-label">
              <div className="avatar-circle-large">
                {avatarPreview ? (
                  <img
                    src={avatarPreview}
                    alt="Profile Preview"
                    className="avatar-img"
                  />
                ) : (
                  <i className="bi bi-person-fill avatar-icon"></i>
                )}
                <span className="add-badge">
                  <i className="bi bi-plus-lg"></i>
                </span>
              </div>
              <span className="upload-text">Upload Profile Photo</span>
            </label>
            <input
              id="avatar-upload"
              type="file"
              accept="image/*"
              onChange={handleAvatarChange}
              className="hidden-avatar-input"
            />
          </div>

          {error && <div className="form-error-alert">{error}</div>}

          <div className="input-row">
            <div className="input-group">
              <label htmlFor="firstName">FIRST NAME</label>
              <div className="input-wrapper">
                <i className="bi bi-person input-icon"></i>
                <input
                  id="firstName"
                  type="text"
                  name="firstName"
                  placeholder="First name"
                  value={formData.firstName}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>

            <div className="input-group">
              <label htmlFor="lastName">LAST NAME</label>
              <div className="input-wrapper">
                <i className="bi bi-person input-icon"></i>
                <input
                  id="lastName"
                  type="text"
                  name="lastName"
                  placeholder="Last name"
                  value={formData.lastName}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>
          </div>

          <div className="input-group">
            <label htmlFor="nationalId">NATIONAL ID (14 DIGITS)</label>
            <div className="input-wrapper">
              <i className="bi bi-card-text input-icon"></i>
              <input
                id="nationalId"
                type="text"
                name="nationalId"
                maxLength={14}
                placeholder="Enter 14-digit National ID"
                value={formData.nationalId}
                onChange={handleNationalIdChange}
                required
              />
            </div>
          </div>

          <div className="input-group">
            <label htmlFor="registrationType">ACCOUNT TYPE</label>
            <select
              id="registrationType"
              name="registrationType"
              className="account-type-select"
              value={formData.registrationType}
              onChange={handleChange}
              required
            >
              <option value="personal">Personal account</option>
              <option value="delivery">Delivery account</option>
              <option value="business">Business / Corporate account</option>
            </select>
          </div>

          <div className="input-group">
            <label htmlFor="address">ADDRESS</label>
            <div className="input-wrapper">
              <i className="bi bi-geo-alt input-icon"></i>
              <input
                id="address"
                type="text"
                name="address"
                placeholder="Street, City, Governorate"
                value={formData.address}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          <div className="input-group">
            <label htmlFor="phone">PHONE NUMBER</label>
            <div className="input-wrapper">
              <i className="bi bi-telephone input-icon"></i>
              <input
                id="phone"
                type="tel"
                name="phone"
                placeholder="01xxxxxxxxx"
                value={formData.phone}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          <div className="input-group">
            <label htmlFor="email">EMAIL ADDRESS</label>
            <div className="input-wrapper">
              <i className="bi bi-envelope input-icon"></i>
              <input
                id="email"
                type="email"
                name="email"
                placeholder="example@email.com"
                value={formData.email}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          <div className="input-group">
            <label htmlFor="password">PASSWORD</label>
            <div className="input-wrapper">
              <i className="bi bi-lock input-icon"></i>
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                name="password"
                placeholder="Create a strong password"
                value={formData.password}
                onChange={handleChange}
                required
              />
              <button
                type="button"
                className="toggle-password-btn"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label="Toggle Password Visibility"
              >
                <i
                  className={`bi ${showPassword ? "bi-eye-slash" : "bi-eye"}`}
                ></i>
              </button>
            </div>

            {formData.password.length > 0 && (
              <ul className="password-rules-list">
                <li className={passwordChecks.minLength ? "valid" : ""}>
                  <i
                    className={`bi ${passwordChecks.minLength ? "bi-check-circle-fill" : "bi-circle"}`}
                  ></i>
                  At least 8 characters
                </li>
                <li className={passwordChecks.hasUpper ? "valid" : ""}>
                  <i
                    className={`bi ${passwordChecks.hasUpper ? "bi-check-circle-fill" : "bi-circle"}`}
                  ></i>
                  One uppercase letter (A-Z)
                </li>
                <li className={passwordChecks.hasLower ? "valid" : ""}>
                  <i
                    className={`bi ${passwordChecks.hasLower ? "bi-check-circle-fill" : "bi-circle"}`}
                  ></i>
                  One lowercase letter (a-z)
                </li>
                <li className={passwordChecks.hasNumber ? "valid" : ""}>
                  <i
                    className={`bi ${passwordChecks.hasNumber ? "bi-check-circle-fill" : "bi-circle"}`}
                  ></i>
                  One number (0-9)
                </li>
                <li className={passwordChecks.hasSpecial ? "valid" : ""}>
                  <i
                    className={`bi ${passwordChecks.hasSpecial ? "bi-check-circle-fill" : "bi-circle"}`}
                  ></i>
                  One special character (@, #, $, %, etc.)
                </li>
              </ul>
            )}
          </div>

          <div className="input-group">
            <label htmlFor="confirmPassword">CONFIRM PASSWORD</label>
            <div className="input-wrapper">
              <i className="bi bi-shield-lock input-icon"></i>
              <input
                id="confirmPassword"
                type={showConfirmPassword ? "text" : "password"}
                name="confirmPassword"
                placeholder="Re-enter password"
                value={formData.confirmPassword}
                onChange={handleChange}
                required
              />
              <button
                type="button"
                className="toggle-password-btn"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label="Toggle Confirm Password Visibility"
              >
                <i
                  className={`bi ${showConfirmPassword ? "bi-eye-slash" : "bi-eye"}`}
                ></i>
              </button>
            </div>
          </div>

          <button type="submit" className="submit-btn" disabled={isLoading}>
            {isLoading ? "CREATING ACCOUNT..." : "CREATE ACCOUNT"}
          </button>

          <p className="auth-redirect-text">
            Already have an account?{" "}
            <Link to="/login" className="auth-redirect-link">
              Login here
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}

export default CreateAccount;
