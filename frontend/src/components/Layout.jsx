// src/components/Layout.jsx
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/login");
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link to="/" className="brand" style={{ textDecoration: "none" }}>
          <span className="brand-lamp" aria-hidden="true" />
          Setu
        </Link>
        {user && (
          <>
            <nav>
              <Link to="/">Journeys</Link>
              <Link to="/journeys/new">Start a journey</Link>
              <Link to="/helpers">Helper network</Link>
            </nav>
            <div className="topbar-user">
              <span>{user.name}</span>
              <button className="btn-ghost" onClick={handleLogout}>Log out</button>
            </div>
          </>
        )}
      </header>
      <main className="page">{children}</main>
      {user && (
        <nav className="bottom-nav">
          <Link to="/">🚆<span>Journeys</span></Link>
          <Link to="/journeys/new">➕<span>Start</span></Link>
          <Link to="/helpers">🤝<span>Helpers</span></Link>
        </nav>
      )}
    </div>
  );
}
