// src/utils/distance.js
const EARTH_RADIUS_M = 6371000;

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Great-circle distance between two lat/lng points in meters.
 */
function haversineMeters(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

/**
 * Classifies whether a traveler's device position is consistent with the
 * train's last known position. Thresholds are deliberately generous because
 * GPS inside a moving train + cell-tower-derived train positions both carry
 * real error margins (commonly 200m-2km for rail telemetry).
 */
function classifyAlignment(distanceMeters) {
  if (distanceMeters == null || Number.isNaN(distanceMeters)) {
    return { status: "unknown", label: "Train position unavailable" };
  }
  if (distanceMeters <= 800) {
    return { status: "aligned", label: "Likely on the train" };
  }
  if (distanceMeters <= 3000) {
    return { status: "uncertain", label: "Position differs from train — verify" };
  }
  return { status: "diverged", label: "Far from train's last known position" };
}

module.exports = { haversineMeters, classifyAlignment };
