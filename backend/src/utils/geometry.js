// src/utils/geometry.js
const { haversineMeters } = require("./distance");

/**
 * Distance from a point to a single line segment, in meters. Projects the
 * point onto the segment in a local equirectangular approximation (fine at
 * the segment lengths involved here — a few km between route vertices),
 * clamps to the segment, then measures the real haversine distance to that
 * clamped point.
 */
function distanceToSegmentMeters(lat, lng, [latA, lngA], [latB, lngB]) {
  // Local flat-earth projection scaled by latitude for the longitude axis.
  const metersPerDegLat = 111320;
  const metersPerDegLng = 111320 * Math.cos((latA * Math.PI) / 180);

  const px = (lng - lngA) * metersPerDegLng;
  const py = (lat - latA) * metersPerDegLat;
  const bx = (lngB - lngA) * metersPerDegLng;
  const by = (latB - latA) * metersPerDegLat;

  const segLenSq = bx * bx + by * by;
  let t = segLenSq > 0 ? (px * bx + py * by) / segLenSq : 0;
  t = Math.max(0, Math.min(1, t));

  const closestLat = latA + t * (latB - latA);
  const closestLng = lngA + t * (lngB - lngA);

  return { distance: haversineMeters(lat, lng, closestLat, closestLng), point: [closestLat, closestLng] };
}

/**
 * Minimum distance from a point to a polyline (array of [lat, lng] pairs),
 * plus the closest point on the line. Returns null for a degenerate route.
 */
function distanceToPolylineMeters(lat, lng, route) {
  if (!Array.isArray(route) || route.length < 2) return null;
  let best = null;
  for (let i = 0; i < route.length - 1; i++) {
    const { distance, point } = distanceToSegmentMeters(lat, lng, route[i], route[i + 1]);
    if (!best || distance < best.distance) best = { distance, point };
  }
  return best;
}

/**
 * Classifies device-to-track distance. GPS fixes inside a moving train,
 * plus the resolution of the bundled route geometry itself, both carry real
 * error — typically in the 200m-1.5km band even when genuinely on board.
 */
function classifyTrackProximity(distanceMeters) {
  if (distanceMeters == null || Number.isNaN(distanceMeters)) {
    return { status: "unknown", label: "Track distance unavailable" };
  }
  if (distanceMeters <= 300) {
    return { status: "aligned", label: "Right on the rail line" };
  }
  if (distanceMeters <= 1500) {
    return { status: "uncertain", label: "Near the rail line — within GPS error margin" };
  }
  return { status: "diverged", label: "Well off the rail line" };
}

module.exports = { distanceToSegmentMeters, distanceToPolylineMeters, classifyTrackProximity };
