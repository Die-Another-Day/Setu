// src/pages/Dashboard.jsx
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";

function JourneyTicket({ journey, onStop, mine }) {
  return (
    <div className={`ticket status-${journey.status}`}>
      <div className="ticket-row">
        <span className="train-no">Train {journey.train_number}</span>
        <span className="kv">{journey.status === "active" ? "Live" : "Ended"}</span>
      </div>
      {journey.train_name && <div style={{ marginTop: 8, fontWeight: 600 }}>{journey.train_name}</div>}
      <div className="ticket-meta">
        {journey.coach_number && <>Coach {journey.coach_number} &nbsp;·&nbsp; </>}
        {journey.seat_number && <>Seat {journey.seat_number} &nbsp;·&nbsp; </>}
        Started {new Date(journey.started_at + "Z").toLocaleString()}
      </div>
      <div className="ticket-actions">
        <Link to={`/journeys/${journey.id}`}><button className="btn-secondary">Open monitor</button></Link>
        {mine && journey.status === "active" && (
          <button className="btn-danger" onClick={() => onStop(journey.id)}>Stop journey</button>
        )}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  async function load() {
    try {
      const res = await api.listJourneys();
      setData(res);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleStop(id) {
    await api.stopJourney(id);
    load();
  }

  if (error) return <div className="error-banner">{error}</div>;
  if (!data) return <p className="lede">Loading your journeys…</p>;

  const activeCount = data.traveling.filter((j) => j.status === "active").length;
  const watchingActiveCount = data.watching.filter((j) => j.status === "active").length;

  return (
    <div>
      <div className="eyebrow">Departure board</div>
      <h1>Your journeys</h1>
      <p className="lede">Start a new journey to share your live location and train number, or open one you've been invited to watch.</p>

      <div className="stat-strip">
        <div className="stat-chip"><span className="stat-number">{activeCount}</span><span className="stat-label">Live journeys of yours</span></div>
        <div className="stat-chip" style={{ animationDelay: "0.05s" }}><span className="stat-number">{watchingActiveCount}</span><span className="stat-label">Live journeys you're watching</span></div>
        <div className="stat-chip" style={{ animationDelay: "0.1s" }}><span className="stat-number">{data.traveling.length + data.watching.length}</span><span className="stat-label">Total journeys on record</span></div>
      </div>

      <h2 style={{ marginTop: 28 }}>Traveling</h2>
      {data.traveling.length === 0 ? (
        <div className="empty-state">No journeys yet. <Link to="/journeys/new">Start one →</Link></div>
      ) : (
        data.traveling.map((j) => <JourneyTicket key={j.id} journey={j} onStop={handleStop} mine />)
      )}

      <h2 style={{ marginTop: 28 }}>Watching</h2>
      {data.watching.length === 0 ? (
        <div className="empty-state">No one has shared a journey with you yet.</div>
      ) : (
        data.watching.map((j) => <JourneyTicket key={j.id} journey={j} />)
      )}
    </div>
  );
}
