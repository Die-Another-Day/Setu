// src/components/HelperPanel.jsx
import { useEffect, useState } from "react";
import { api } from "../api/client";

function formatDistance(m) {
  if (m == null) return "Distance unknown";
  return m < 1000 ? `${Math.round(m)} m away` : `${(m / 1000).toFixed(1)} km away`;
}

export default function HelperPanel({ journeyId, trainNumber }) {
  const [helpers, setHelpers] = useState(null);
  const [error, setError] = useState("");
  const [requestedIds, setRequestedIds] = useState([]);

  async function load() {
    try {
      const res = await api.discoverHelpers(journeyId);
      setHelpers(res.helpers);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, [journeyId]);

  async function handleRequest(helperId) {
    try {
      await api.requestHelp({
        journeyId,
        helperId,
        message: "Can't reach the traveler by call/text — could you check on them?",
      });
      setRequestedIds((ids) => [...ids, helperId]);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="ticket">
      <h2>Helper network</h2>
      <p className="lede" style={{ marginBottom: 14, fontSize: "0.88rem" }}>
        Fellow travelers on train {trainNumber} who've volunteered to help if someone isn't responding.
      </p>
      {error && <div className="error-banner">{error}</div>}
      {!helpers ? (
        <p className="kv">Looking for helpers…</p>
      ) : helpers.length === 0 ? (
        <div className="empty-state">No helpers registered for this train yet.</div>
      ) : (
        helpers.map((h) => (
          <div key={h.id} className="ticket helper-card" style={{ marginBottom: 10 }}>
            <div>
              <strong>{h.name}</strong>
              <div className="ticket-meta">
                {h.coachNumber && <>Coach {h.coachNumber} · </>}
                {h.seatNumber && <>Seat {h.seatNumber} · </>}
                <a href={`tel:${h.contactNumber}`}>{h.contactNumber}</a>
              </div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div className="helper-distance">{formatDistance(h.distanceMeters)}</div>
              <button
                className="btn-secondary"
                style={{ marginTop: 8 }}
                disabled={requestedIds.includes(h.id)}
                onClick={() => handleRequest(h.id)}
              >
                {requestedIds.includes(h.id) ? "Request sent" : "Ask them to check"}
              </button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
