// src/services/crowdEstimate.service.js
const db = require("../db");

const TRAVELER_FRESHNESS_MS = 5 * 60 * 1000;
const HELPER_FRESHNESS_MS = 60 * 60 * 1000;

function ageMs(sqliteTimestamp) {
  return Date.now() - new Date(sqliteTimestamp + "Z").getTime();
}

function computeCrowdEstimate(trainNumber, excludeJourneyId) {
  const travelerRows = db
    .prepare(
      `SELECT jl.lat, jl.lng, jl.recorded_at
       FROM journey_locations jl
       JOIN journeys j ON j.id = jl.journey_id
       WHERE j.train_number = ? AND j.status = 'active' AND j.id != ?
         AND jl.recorded_at = (
           SELECT MAX(recorded_at) FROM journey_locations WHERE journey_id = jl.journey_id
         )`
    )
    .all(trainNumber, excludeJourneyId)
    .filter((r) => ageMs(r.recorded_at) <= TRAVELER_FRESHNESS_MS);

  const helperRows = db
    .prepare(
      `SELECT lat, lng, updated_at FROM helpers
       WHERE train_number = ? AND is_active = 1 AND lat IS NOT NULL AND lng IS NOT NULL`
    )
    .all(trainNumber)
    .filter((r) => ageMs(r.updated_at) <= HELPER_FRESHNESS_MS);

  const points = [...travelerRows.map((r) => [r.lat, r.lng]), ...helperRows.map((r) => [r.lat, r.lng])];
  if (points.length === 0) return null;

  const lat = points.reduce((sum, p) => sum + p[0], 0) / points.length;
  const lng = points.reduce((sum, p) => sum + p[1], 0) / points.length;

  return { lat, lng, travelerCount: travelerRows.length, helperCount: helperRows.length };
}

module.exports = { computeCrowdEstimate };
