import { useEffect, useRef, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: "📊" },
  { to: "/screener", label: "Screener", icon: "🔍" },
  { to: "/portfolio", label: "Portfolio", icon: "💼" },
  { to: "/analysis", label: "Analysis", icon: "🧠" },
  { to: "/news", label: "News", icon: "📰", live: true },
];

function Avatar({ user, profile }) {
  const initials = (profile?.display_name || user?.email || "?")
    .split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
  return (
    <div style={{
      width: 32, height: 32, borderRadius: "50%",
      background: "linear-gradient(135deg, var(--primary), var(--primary-dark))",
      display: "flex", alignItems: "center", justifyContent: "center",
      fontWeight: 800, fontSize: "0.72rem", color: "#fff", flexShrink: 0,
      border: "2px solid rgba(99,102,241,0.4)",
    }}>
      {initials}
    </div>
  );
}

export default function Navbar() {
  const [time, setTime] = useState(new Date());
  const [menuOpen, setMenuOpen] = useState(false);
  const { user, profile, signOut } = useAuth();
  const navigate = useNavigate();
  const menuRef = useRef(null);

  useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Close menu on outside click
  useEffect(() => {
    const handler = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const isMarketOpen = () => {
    const h = time.getHours(), m = time.getMinutes();
    const mins = h * 60 + m;
    const day = time.getDay();
    return day >= 1 && day <= 5 && mins >= 555 && mins < 930;
  };

  const timeStr = time.toLocaleTimeString("en-IN", {
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    timeZone: "Asia/Kolkata",
  });

  async function handleSignOut() {
    setMenuOpen(false);
    await signOut();
    navigate("/auth", { replace: true });
  }

  return (
    <nav className="navbar">
      <div className="navbar-brand">
        <div className="brand-icon">📈</div>
        <span>NSM Pro</span>
      </div>

      <div className="navbar-nav">
        {NAV_ITEMS.map(({ to, label, icon, live }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
          >
            <span>{icon}</span>
            <span>{label}</span>
            {live && (
              <span style={{
                fontSize: "0.5rem", fontWeight: 900, padding: "1px 5px", borderRadius: 8,
                background: "var(--loss)", color: "#fff", letterSpacing: "0.04em",
                animation: "pulse-dot 2s infinite",
              }}>LIVE</span>
            )}
          </NavLink>
        ))}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        {/* Market status */}
        <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.75rem", fontWeight: 600 }}>
          <span style={{
            width: 7, height: 7, borderRadius: "50%",
            background: isMarketOpen() ? "var(--gain)" : "var(--loss)",
            boxShadow: isMarketOpen() ? "0 0 6px var(--gain)" : "none",
            animation: isMarketOpen() ? "pulse-dot 2s infinite" : "none",
          }} />
          <span style={{ color: isMarketOpen() ? "var(--gain)" : "var(--text-muted)" }}>
            {isMarketOpen() ? "Market Open" : "Market Closed"}
          </span>
        </div>

        <div className="navbar-time">🇮🇳 IST {timeStr}</div>

        {/* User menu */}
        {user ? (
          <div style={{ position: "relative" }} ref={menuRef}>
            <button
              id="user-menu-btn"
              onClick={() => setMenuOpen(o => !o)}
              style={{
                display: "flex", alignItems: "center", gap: 8,
                background: "var(--bg-elevated)", border: "1px solid var(--border)",
                borderRadius: "var(--r-full)", padding: "4px 10px 4px 4px",
                cursor: "pointer", transition: "all 0.15s",
              }}
            >
              <Avatar user={user} profile={profile} />
              <span style={{ fontSize: "0.75rem", color: "var(--text-secondary)", maxWidth: 100, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {profile?.display_name || user.email?.split("@")[0]}
              </span>
              <span style={{ fontSize: "0.6rem", color: "var(--text-muted)" }}>▾</span>
            </button>

            {menuOpen && (
              <div style={{
                position: "absolute", right: 0, top: "calc(100% + 8px)",
                background: "var(--bg-surface)", border: "1px solid var(--border-strong)",
                borderRadius: "var(--r-md)", width: 200, zIndex: 500,
                boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
                overflow: "hidden",
              }}>
                <div style={{ padding: "12px 14px", borderBottom: "1px solid var(--border)" }}>
                  <div style={{ fontWeight: 700, fontSize: "0.82rem", marginBottom: 2 }}>
                    {profile?.display_name || "User"}
                  </div>
                  <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {user.email}
                  </div>
                </div>
                <button
                  id="nav-portfolio-link"
                  onClick={() => { setMenuOpen(false); navigate("/portfolio"); }}
                  style={{ width: "100%", padding: "10px 14px", textAlign: "left", background: "none", border: "none", cursor: "pointer", color: "var(--text-secondary)", fontSize: "0.82rem", display: "flex", alignItems: "center", gap: 8 }}
                >
                  💼 My Portfolio
                </button>
                <button
                  id="nav-signout"
                  onClick={handleSignOut}
                  style={{ width: "100%", padding: "10px 14px", textAlign: "left", background: "none", border: "none", cursor: "pointer", color: "var(--loss)", fontSize: "0.82rem", display: "flex", alignItems: "center", gap: 8, borderTop: "1px solid var(--border)" }}
                >
                  ↩ Sign Out
                </button>
              </div>
            )}
          </div>
        ) : (
          <button
            id="nav-signin"
            onClick={() => navigate("/auth")}
            className="btn btn-primary btn-sm"
          >
            Sign In
          </button>
        )}
      </div>
    </nav>
  );
}
