// src/routes/journey.routes.js
const express = require("express");
const { v4: uuid } = require("uuid");
const db = require("../db");
const { requireAuth } = require("../middleware/auth.middleware");
const { refreshTrainPosition, resolveTrainPosition, getLatestTrainPosition } = require("../services/trainTracking.service");
//const { refreshTrainPosition, getLatestTrainPosition } = require("../services/trainTracking.service");
const { getRouteForTrain } = require("../services/trainRoute.service");
const { haversineMeters, classifyAlignment } = require("../utils/distance");
const { distanceToPolylineMeters, classifyTrackProximity } = require("../utils/geometry");

const router = express.Router();

function journeyWithAccessCheck(journeyId, userId) {
  const journey = db.prepare("SELECT * FROM journeys WHERE id = ?").get(journeyId);
  if (!journey) return { journey: null, allowed: false };
  if (journey.traveler_id === userId) return { journey, allowed: true, role: "traveler" };
  const isViewer = db
    .prepare("SELECT 1 FROM journey_viewers WHERE journey_id = ? AND viewer_id = ?")
    .get(journeyId, userId);
  return { journey, allowed: !!isViewer, role: isViewer ? "viewer" : null };
}

// Create + start a journey
router.post("/", requireAuth, (req, res) => {
  const { trainNumber, trainName, coachNumber, seatNumber, originStation, destinationStation, viewerPhones } =
    req.body || {};
  if (!trainNumber || !trainNumber.trim()) {
    return res.status(400).json({ error: "trainNumber is required" });
  }
  const id = uuid();
  db.prepare(
    `INSERT INTO journeys (id, traveler_id, train_number, train_name, coach_number, seat_number, origin_station, destination_station)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    req.user.id,
    trainNumber.trim(),
    trainName || null,
    coachNumber || null,
    seatNumber || null,
    originStation || null,
    destinationStation || null
  );

  // Attach viewers by phone number, if those users already have accounts.
  const addedViewers = [];
  const skippedViewers = [];
  for (const phone of viewerPhones || []) {
    const viewer = db.prepare("SELECT id, name, phone FROM users WHERE phone = ?").get(String(phone).trim());
    if (!viewer) {
      skippedViewers.push(phone);
      continue;
    }
    db.prepare(
      "INSERT OR IGNORE INTO journey_viewers (id, journey_id, viewer_id) VALUES (?, ?, ?)"
    ).run(uuid(), id, viewer.id);
    addedViewers.push(viewer);
  }

  const journey = db.prepare("SELECT * FROM journeys WHERE id = ?").get(id);
  res.status(201).json({ journey, addedViewers, skippedViewers });
});

// List journeys I'm traveling on or watching
router.get("/", requireAuth, (req, res) => {
  const mine = db.prepare("SELECT * FROM journeys WHERE traveler_id = ? ORDER BY started_at DESC").all(req.user.id);
  const watching = db
    .prepare(
      `SELECT j.* FROM journeys j
       JOIN journey_viewers v ON v.journey_id = j.id
       WHERE v.viewer_id = ? ORDER BY j.started_at DESC`
    )
    .all(req.user.id);
  res.json({ traveling: mine, watching });
});

// Add a viewer to an existing journey
router.post("/:id/viewers", requireAuth, (req, res) => {
  const { journey, allowed, role } = journeyWithAccessCheck(req.params.id, req.user.id);
  if (!journey) return res.status(404).json({ error: "Journey not found" });
  if (role !== "traveler") return res.status(403).json({ error: "Only the traveler can manage viewers" });

  const { phone } = req.body || {};
  const viewer = db.prepare("SELECT id, name, phone FROM users WHERE phone = ?").get(String(phone || "").trim());
  if (!viewer) return res.status(404).json({ error: "No Setu account found with that phone number" });

  db.prepare("INSERT OR IGNORE INTO journey_viewers (id, journey_id, viewer_id) VALUES (?, ?, ?)").run(
    uuid(),
    journey.id,
    viewer.id
  );
  res.status(201).json({ viewer });
});

router.delete("/:id/viewers/:viewerId", requireAuth, (req, res) => {
  const { journey, role } = journeyWithAccessCheck(req.params.id, req.user.id);
  if (!journey) return res.status(404).json({ error: "Journey not found" });
  if (role !== "traveler") return res.status(403).json({ error: "Only the traveler can manage viewers" });
  db.prepare("DELETE FROM journey_viewers WHERE journey_id = ? AND viewer_id = ?").run(journey.id, req.params.viewerId);
  res.status(204).end();
});

// Stop a journey
router.post("/:id/stop", requireAuth, (req, res) => {
  const { journey, role } = journeyWithAccessCheck(req.params.id, req.user.id);
  if (!journey) return res.status(404).json({ error: "Journey not found" });
  if (role !== "traveler") return res.status(403).json({ error: "Only the traveler can stop their own journey" });
  db.prepare("UPDATE journeys SET status = 'stopped', stopped_at = datetime('now') WHERE id = ?").run(journey.id);
  res.json({ journey: db.prepare("SELECT * FROM journeys WHERE id = ?").get(journey.id) });
});

// Full monitoring snapshot: latest device location, latest train position, alignment
router.get("/:id/monitor", requireAuth, async (req, res) => {
  const { journey, allowed } = journeyWithAccessCheck(req.params.id, req.user.id);
  if (!journey) return res.status(404).json({ error: "Journey not found" });
  if (!allowed) return res.status(403).json({ error: "You do not have access to this journey" });

  const deviceLocation = db
    .prepare("SELECT * FROM journey_locations WHERE journey_id = ? ORDER BY recorded_at DESC LIMIT 1")
    .get(journey.id);

  // Refresh train position if it's stale (>2 minutes) or missing, then read latest.
  let trainPosition = getLatestTrainPosition(journey.train_number);
  const staleMs = trainPosition ? Date.now() - new Date(trainPosition.recorded_at + "Z").getTime() : Infinity;
  let trainPositionReason = null;
  if (!trainPosition || staleMs > 2 * 60 * 1000) {
    const refreshResult = await resolveTrainPosition(journey.train_number, journey.id);
    if (!refreshResult.available) trainPositionReason = refreshResult.reason;
  //  await refreshTrainPosition(journey.train_number);
    trainPosition = getLatestTrainPosition(journey.train_number);
  }

  let alignment = classifyAlignment(null);
  let distanceMeters = null;
  if (deviceLocation && trainPosition) {
    distanceMeters = haversineMeters(deviceLocation.lat, deviceLocation.lng, trainPosition.lat, trainPosition.lng);
    alignment = classifyAlignment(distanceMeters);
  }

  res.json({
    journey,
    deviceLocation: deviceLocation || null,
    trainPosition: trainPosition || null,
    trainPositionReason: trainPosition ? null : trainPositionReason,
    distanceMeters,
    alignment,
  });
});

// Location history (for drawing the path on the map)
router.get("/:id/locations", requireAuth, (req, res) => {
  const { journey, allowed } = journeyWithAccessCheck(req.params.id, req.user.id);
  if (!journey) return res.status(404).json({ error: "Journey not found" });
  if (!allowed) return res.status(403).json({ error: "You do not have access to this journey" });
  const locations = db
    .prepare("SELECT lat, lng, recorded_at FROM journey_locations WHERE journey_id = ? ORDER BY recorded_at ASC")
    .all(journey.id);
  res.json({ locations });
});

// Real route geometry for this journey's train, plus how far the device's
// last known location sits from that actual rail line. Works even without
// a live train-tracking provider configured.
router.get("/:id/track", requireAuth, (req, res) => {
  const { journey, allowed } = journeyWithAccessCheck(req.params.id, req.user.id);
  if (!journey) return res.status(404).json({ error: "Journey not found" });
  if (!allowed) return res.status(403).json({ error: "You do not have access to this journey" });

  const routeInfo = getRouteForTrain(journey.train_number);
  if (!routeInfo) {
    return res.json({ available: false, reason: "No bundled route found for this train number" });
  }

  const deviceLocation = db
    .prepare("SELECT * FROM journey_locations WHERE journey_id = ? ORDER BY recorded_at DESC LIMIT 1")
    .get(journey.id);

  let trackDistanceMeters = null;
  let trackProximity = classifyTrackProximity(null);
  if (deviceLocation) {
    const nearest = distanceToPolylineMeters(deviceLocation.lat, deviceLocation.lng, routeInfo.route);
    if (nearest) {
      trackDistanceMeters = nearest.distance;
      trackProximity = classifyTrackProximity(nearest.distance);
    }
  }

  res.json({
    available: true,
    trainName: routeInfo.name,
    from: routeInfo.from,
    to: routeInfo.to,
    route: routeInfo.route,
    trackDistanceMeters,
    trackProximity,
  });
});

module.exports = { router, journeyWithAccessCheck };
