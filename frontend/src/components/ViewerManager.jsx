// src/components/ViewerManager.jsx
import { useState } from "react";
import { api } from "../api/client";

export default function ViewerManager({ journeyId }) {
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleAdd(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    try {
      const res = await api.addViewer(journeyId, phone);
      setMessage(`${res.viewer.name} can now watch this journey.`);
      setPhone("");
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="ticket">
      <h2>Manage who can watch</h2>
      {error && <div className="error-banner">{error}</div>}
      {message && <div className="note-banner">{message}</div>}
      <form onSubmit={handleAdd} className="field-row">
        <input placeholder="Add by phone number" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <button className="btn-secondary" type="submit">Add viewer</button>
      </form>
    </div>
  );
}
