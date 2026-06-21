// src/utils/geometry.js
const EARTH_RADIUS_M = 6371000;
function toRad(d) { return (d * Math.PI) / 180; }

export function haversineMeters(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return EARTH_RADIUS_M * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function distanceToSegmentMeters(lat, lng, [latA, lngA], [latB, lngB]) {
  const metersPerDegLat = 111320;
  const metersPerDegLng = 111320 * Math.cos((latA * Math.PI) / 180);
  const px = (lng - lngA) * metersPerDegLng;
  const py = (lat - latA) * metersPerDegLat;
  const bx = (lngB - lngA) * metersPerDegLng;
  const by = (latB - latA) * metersPerDegLat;
  const segLenSq = bx * bx + by * by;
  let t = segLenSq > 0 ? (px * bx + py * by) / segLenSq : 0;
  t = Math.max(0, Math.min(1, t));
  const cLat = latA + t * (latB - latA);
  const cLng = lngA + t * (lngB - lngA);
  return haversineMeters(lat, lng, cLat, cLng);
}

export function distanceToPolylineMeters(lat, lng, route) {
  if (!Array.isArray(route) || route.length < 2) return null;
  let best = Infinity;
  for (let i = 0; i < route.length - 1; i++) {
    const d = distanceToSegmentMeters(lat, lng, route[i], route[i + 1]);
    if (d < best) best = d;
  }
  return best;
}

export function classifyTrackProximity(distanceMeters) {
  if (distanceMeters == null || Number.isNaN(distanceMeters)) {
    return { status: "unknown", label: "Track distance unavailable" };
  }
  if (distanceMeters <= 300) return { status: "aligned", label: "Right on the rail line" };
  if (distanceMeters <= 1500) return { status: "uncertain", label: "Near the rail line — within GPS error margin" };
  return { status: "diverged", label: "Well off the rail line" };
}
