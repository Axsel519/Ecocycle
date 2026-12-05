import { useLocation } from "react-router-dom";
import "../Styles/Sidebar.css";

const SIDEBAR_BANNERS = {
  "/login": [
    { src: "/images/LoginLayout1.png", alt: "Login Banner 1" },
    { src: "/images/LoginLayout2.png", alt: "Login Banner 2" },
  ],
  "/register": [
    { src: "/images/LoginLayout1.png", alt: "Register Banner 1" },
    { src: "/images/per.png", alt: "Register Banner 2" },
  ],
  "/create-account": [
    { src: "/images/LoginLayout1.png", alt: "Register Banner 1" },
    { src: "/images/per.png", alt: "Register Banner 2" },
  ],
  "/dashboard": [
    { src: "/images/Dashboard-Banner1.jpg", alt: "Dashboard Banner 1" },
  ],
  "/how-it-works": [{ src: "/images/Howlayout.png", alt: "How It Works" }],
  "/rewards": [
    { src: "/images/DISCOUNT.png", alt: "Rewards Banner 1" },
    { src: "/images/How.png", alt: "Rewards Banner 2" },
  ],
};

const DEFAULT_BANNERS = [
  { src: "/images/Pickup.png", alt: "Pickup Service" },
  { src: "/images/LOGISTICS.png", alt: "Logistics Information" },
];

function Sidebar() {
  const location = useLocation();
  const currentPath = location.pathname.toLowerCase();
  const banners = SIDEBAR_BANNERS[currentPath] || DEFAULT_BANNERS;

  return (
    <aside className="sidebar-content">
      <div className="sidebar-card">
        {banners.map((banner, index) => (
          <img key={index} src={banner.src} alt={banner.alt} loading="lazy" />
        ))}
      </div>

      <div className="followus-section">
        <h3 className="followus-title">
          JOIN THE MOVEMENT TO A SUSTAINABLE FUTURE
        </h3>

        <div className="download-buttons">
          <a
            href="https://apple.com"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-download-dark"
          >
            <i className="bi bi-apple"></i>
            <div className="btn-text">
              <span className="btn-small-text">Download on the</span>
              <span className="btn-large-text">App Store</span>
            </div>
          </a>

          <a
            href="https://play.google.com/store/apps"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-download-dark"
          >
            <i className="bi bi-google-play"></i>
            <div className="btn-text">
              <span className="btn-small-text">GET IT ON</span>
              <span className="btn-large-text">Google Play</span>
            </div>
          </a>
        </div>
      </div>
    </aside>
  );
}

export default Sidebar;
