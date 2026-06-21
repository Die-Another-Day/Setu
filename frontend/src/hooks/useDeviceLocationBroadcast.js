// src/hooks/useDeviceLocationBroadcast.js
import { useEffect, useRef, useState } from "react";
import { getSocket } from "../api/socket";

/**
 * When `active` is true, watches the real browser/device GPS
 * (navigator.geolocation.watchPosition) and pushes each fix over the
 * journey's Socket.IO room. This is the traveler's side of the dual
 * tracking system — it never sends synthetic coordinates.
 */
export function useDeviceLocationBroadcast(journeyId, active) {
  const [permissionError, setPermissionError] = useState("");
  const [lastSent, setLastSent] = useState(null);
  const watchIdRef = useRef(null);

  useEffect(() => {
    if (!active || !journeyId) return undefined;

    if (!("geolocation" in navigator)) {
      setPermissionError("This device/browser does not expose a GPS API.");
      return undefined;
    }

    const socket = getSocket();
    socket.emit("journey:join", { journeyId }, (ack) => {
      if (!ack?.ok) setPermissionError(ack?.error || "Could not join journey channel");
    });

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy, speed } = pos.coords;
        socket.emit(
          "location:update",
          { journeyId, lat: latitude, lng: longitude, accuracyM: accuracy, speedMps: speed ?? null },
          (ack) => {
            if (!ack?.ok) setPermissionError(ack?.error || "Could not send location");
          }
        );
        setLastSent({ lat: latitude, lng: longitude, accuracy, at: new Date() });
      },
      (err) => setPermissionError(err.message),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );

    return () => {
      if (watchIdRef.current != null) navigator.geolocation.clearWatch(watchIdRef.current);
      socket.emit("journey:leave", { journeyId });
    };
  }, [journeyId, active]);

  return { permissionError, lastSent };
}
