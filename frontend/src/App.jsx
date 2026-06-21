// src/App.jsx
import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import Layout from "./components/Layout";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Dashboard from "./pages/Dashboard";
import NewJourney from "./pages/NewJourney";
import JourneyMonitor from "./pages/JourneyMonitor";
import Helpers from "./pages/Helpers";

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="auth-shell"><p className="lede">Loading…</p></div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/" element={<Protected><Dashboard /></Protected>} />
        <Route path="/journeys/new" element={<Protected><NewJourney /></Protected>} />
        <Route path="/journeys/:id" element={<Protected><JourneyMonitor /></Protected>} />
        <Route path="/helpers" element={<Protected><Helpers /></Protected>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
