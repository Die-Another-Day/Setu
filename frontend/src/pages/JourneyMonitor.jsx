// src/pages/JourneyMonitor.jsx
import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { getSocket } from "../api/socket";
import MapView from "../components/MapView";
import SignalIndicator from "../components/SignalIndicator";
import TrackProximityIndicator from "../components/TrackProximityIndicator";
import { useDeviceLocationBroadcast } from "../hooks/useDeviceLocationBroadcast";
import HelperPanel from "../components/HelperPanel";
import ViewerManager from "../components/ViewerManager";
import { distanceToPolylineMeters, classifyTrackProximity } from "../utils/geometry";

export default function JourneyMonitor() {
  const { id } = useParams();
  const { user } = useAuth();
  const [snapshot, setSnapshot] = useState(null);
  const [path, setPath] = useState([]);
  const [track, setTrack] = useState(null);
  const [trackDistanceMeters, setTrackDistanceMeters] = useState(null);
  const [error, setError] = useState("");
  const [sharing, setSharing] = useState(false);

  const isTraveler = snapshot?.journey?.traveler_id === user?.id;

  function recomputeTrackDistance(routeData, loc) {
    if (!routeData?.available || !loc) {
      setTrackDistanceMeters(null);
      return;
    }
    const d = distanceToPolylineMeters(loc.lat, loc.lng, routeData.route);
    setTrackDistanceMeters(d);
  }

  const load = useCallback(async () => {
    try {
      const [res, trackRes] = await Promise.all([api.monitorJourney(id), api.journeyTrack(id)]);
      setSnapshot(res);
      setTrack(trackRes);
      if (res.deviceLocation) {
        const hist = await api.journeyLocations(id);
        setPath(hist.locations.map((l) => [l.lat, l.lng]));
        recomputeTrackDistance(trackRes, res.deviceLocation);
      }
    } catch (err) {
      setError(err.message);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // Live updates over the socket, for everyone viewing this journey.
  useEffect(() => {
    const socket = getSocket();
    socket.emit("journey:join", { journeyId: id });
    function onBroadcast(payload) {
      if (payload.journeyId !== id) return;
      const newLoc = { lat: payload.lat, lng: payload.lng, recorded_at: payload.recordedAt };
      setSnapshot((prev) => ({
        ...prev,
        deviceLocation: newLoc,
        trainPosition: payload.trainPosition,
        distanceMeters: payload.distanceMeters,
        alignment: payload.alignment,
      }));
      setPath((prev) => [...prev, [payload.lat, payload.lng]]);
      // Track distance arrives pre-computed from the server too, but we
      // also have the route geometry locally — recompute instantly so the
      // UI never waits on a round trip for this number.
      setTrack((prevTrack) => {
        recomputeTrackDistance(prevTrack, newLoc);
        return prevTrack;
      });
    }
    socket.on("location:broadcast", onBroadcast);
    return () => {
      socket.off("location:broadcast", onBroadcast);
      socket.emit("journey:leave", { journeyId: id });
    };
  }, [id]);

  const { permissionError, lastSent } = useDeviceLocationBroadcast(id, sharing && isTraveler);

  async function handleStop() {
    await api.stopJourney(id);
    load();
    setSharing(false);
  }

  if (error) return <div className="error-banner">{error}</div>;
  if (!snapshot) return <p className="lede">Loading journey…</p>;

  const { journey, deviceLocation, trainPosition, distanceMeters, alignment } = snapshot;
  const trackProximity = classifyTrackProximity(trackDistanceMeters);

  return (
    <div>
      <div className="eyebrow">{isTraveler ? "Your journey" : "Watching"}</div>
      <div className="ticket-row" style={{ marginBottom: 6 }}>
        <h1 style={{ marginBottom: 0 }}>
          Train {journey.train_number}
          {journey.train_name ? ` · ${journey.train_name}` : ""}
        </h1>
      </div>
      <div className="ticket-meta" style={{ marginBottom: 16 }}>
        {journey.coach_number && <>Coach {journey.coach_number} · </>}
        {journey.seat_number && <>Seat {journey.seat_number} · </>}
        Status: {journey.status}
      </div>

      <div className="signal-row">
        <SignalIndicator alignment={alignment} distanceMeters={distanceMeters} />
        {track?.available && (
          <TrackProximityIndicator proximity={trackProximity} distanceMeters={trackDistanceMeters} />
        )}
      </div>

      {!trainPosition && (
        <div className="note-banner" style={{ marginTop: 14 }}>
          Live train position isn't configured on this server yet, so only the traveler's device location is
          shown. There's a free way to enable it — see "Configuring live train tracking" in the project README.
        </div>
      )}
      {track?.available === false && (
        <div className="note-banner" style={{ marginTop: 14 }}>
          No bundled rail-line geometry found for train {journey.train_number} — the route line and
          track-distance check aren't available for this specific train number.
        </div>
      )}

      <div style={{ marginTop: 16 }}>
        <MapView deviceLocation={deviceLocation} trainPosition={trainPosition} path={path} track={track?.available ? track : null} />
      </div>

      {isTraveler && journey.status === "active" && (
        <div className="ticket">
          <h2>Share your live location</h2>
          {permissionError && <div className="error-banner">{permissionError}</div>}
          {!sharing ? (
            <button className="btn-primary" onClick={() => setSharing(true)}>
              Start sharing my device location
            </button>
          ) : (
            <>
              <p className="kv">
                {lastSent
                  ? `Last sent ${lastSent.at.toLocaleTimeString()} · accuracy ±${Math.round(lastSent.accuracy)}m`
                  : "Waiting for first GPS fix…"}
              </p>
              <button className="btn-secondary" onClick={() => setSharing(false)}>Pause sharing</button>
            </>
          )}
          <div className="ticket-actions">
            <button className="btn-danger" onClick={handleStop}>Stop journey entirely</button>
          </div>
        </div>
      )}

      {isTraveler && <ViewerManager journeyId={id} />}

      <HelperPanel journeyId={id} trainNumber={journey.train_number} />
    </div>
  );
}
