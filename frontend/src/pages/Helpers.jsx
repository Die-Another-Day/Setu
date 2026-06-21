// src/pages/Helpers.jsx
import { useEffect, useState } from "react";
import { api } from "../api/client";

export default function Helpers() {
  const [form, setForm] = useState({ trainNumber: "", coachNumber: "", seatNumber: "", contactNumber: "" });
  const [mine, setMine] = useState([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const res = await api.myHelperRecords();
      setMine(res.helpers);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  function captureLocation() {
    if (!("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setForm((f) => ({ ...f, lat: pos.coords.latitude, lng: pos.coords.longitude })),
      () => {}
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);
    try {
      await api.registerHelper(form);
      setMessage(`You're now listed as a helper on train ${form.trainNumber}.`);
      setForm({ trainNumber: "", coachNumber: "", seatNumber: "", contactNumber: form.contactNumber });
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeactivate(id) {
    await api.deactivateHelper(id);
    load();
  }

  return (
    <div>
      <div className="eyebrow">Helper network</div>
      <h1>Volunteer as a helper</h1>
      <p className="lede">
        If you're traveling on a train, you can list yourself so other passengers' worried families can ask
        you to check on them in person if they go quiet. Your number is only shown when someone on the same
        train requests help.
      </p>
      {error && <div className="error-banner">{error}</div>}
      {message && <div className="note-banner">{message}</div>}
      <form onSubmit={handleSubmit}>
        <div className="field-row">
          <div className="field">
            <label htmlFor="hTrain">Train number</label>
            <input id="hTrain" value={form.trainNumber} onChange={(e) => update("trainNumber", e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="hContact">Contact number</label>
            <input id="hContact" value={form.contactNumber} onChange={(e) => update("contactNumber", e.target.value)} required />
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="hCoach">Coach</label>
            <input id="hCoach" value={form.coachNumber} onChange={(e) => update("coachNumber", e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="hSeat">Seat</label>
            <input id="hSeat" value={form.seatNumber} onChange={(e) => update("seatNumber", e.target.value)} />
          </div>
        </div>
        <button type="button" className="btn-secondary" onClick={captureLocation} style={{ marginBottom: 16 }}>
          Use my current location
        </button>
        <br />
        <button className="btn-primary" type="submit" disabled={busy}>
          {busy ? "Registering…" : "Register as helper"}
        </button>
      </form>

      <hr className="section-divider" />
      <h2>Your active helper listings</h2>
      {mine.length === 0 ? (
        <div className="empty-state">You're not listed as a helper on any train right now.</div>
      ) : (
        mine.map((h) => (
          <div key={h.id} className="ticket">
            <div className="ticket-row">
              <span className="train-no">Train {h.train_number}</span>
              <span className="kv">{h.is_active ? "Active" : "Inactive"}</span>
            </div>
            <div className="ticket-meta">
              {h.coach_number && <>Coach {h.coach_number} · </>}
              {h.seat_number && <>Seat {h.seat_number}</>}
            </div>
            {h.is_active === 1 && (
              <div className="ticket-actions">
                <button className="btn-secondary" onClick={() => handleDeactivate(h.id)}>Stand down</button>
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}
