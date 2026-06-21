// src/pages/NewJourney.jsx
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/client";

export default function NewJourney() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    trainNumber: "",
    trainName: "",
    coachNumber: "",
    seatNumber: "",
    originStation: "",
    destinationStation: "",
  });
  const [viewerPhone, setViewerPhone] = useState("");
  const [viewerPhones, setViewerPhones] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  function addViewer() {
    const trimmed = viewerPhone.trim();
    if (trimmed && !viewerPhones.includes(trimmed)) {
      setViewerPhones((v) => [...v, trimmed]);
      setViewerPhone("");
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await api.createJourney({ ...form, viewerPhones });
      navigate(`/journeys/${res.journey.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="eyebrow">New journey</div>
      <h1>Start sharing your journey</h1>
      <p className="lede">
        Enter your train number and who should be able to watch. Once started, your device will stream its
        live location to everyone you add below.
      </p>
      {error && <div className="error-banner">{error}</div>}
      <form onSubmit={handleSubmit}>
        <div className="field-row">
          <div className="field">
            <label htmlFor="trainNumber">Train number</label>
            <input id="trainNumber" placeholder="12951" value={form.trainNumber} onChange={(e) => update("trainNumber", e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="trainName">Train name (optional)</label>
            <input id="trainName" placeholder="Mumbai Rajdhani" value={form.trainName} onChange={(e) => update("trainName", e.target.value)} />
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="coachNumber">Coach</label>
            <input id="coachNumber" placeholder="B4" value={form.coachNumber} onChange={(e) => update("coachNumber", e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="seatNumber">Seat</label>
            <input id="seatNumber" placeholder="22" value={form.seatNumber} onChange={(e) => update("seatNumber", e.target.value)} />
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="originStation">From</label>
            <input id="originStation" placeholder="Vadodara Jn" value={form.originStation} onChange={(e) => update("originStation", e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="destinationStation">To</label>
            <input id="destinationStation" placeholder="Mumbai Central" value={form.destinationStation} onChange={(e) => update("destinationStation", e.target.value)} />
          </div>
        </div>

        <hr className="section-divider" />

        <div className="field">
          <label htmlFor="viewerPhone">Share with (phone number)</label>
          <div className="field-row">
            <input
              id="viewerPhone"
              placeholder="9123456780"
              value={viewerPhone}
              onChange={(e) => setViewerPhone(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addViewer(); } }}
            />
            <button type="button" className="btn-secondary" onClick={addViewer}>Add</button>
          </div>
        </div>
        {viewerPhones.length > 0 && (
          <p className="kv" style={{ marginBottom: 16 }}>
            Sharing with: {viewerPhones.join(", ")}
          </p>
        )}
        <p className="lede" style={{ marginTop: -8, fontSize: "0.85rem" }}>
          They need a Setu account under that exact number — you can add more viewers later from the monitor screen.
        </p>

        <button className="btn-primary" type="submit" disabled={busy}>
          {busy ? "Starting…" : "Start journey"}
        </button>
      </form>
    </div>
  );
}
