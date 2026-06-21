// src/sockets/location.socket.js
//
// Real-time channel. Two roles connect:
//  - the traveler's device, which emits "location:update" every few seconds
//  - viewers (family/friends), who join a journey's room read-only
//
// Every inbound point is persisted (journey_locations) AND rebroadcast
// immediately to everyone in the journey's room, so viewers see motion
// live without polling.

const { v4: uuid } = require("uuid");
const db = require("../db");
const { verifyToken } = require("../utils/jwt");
const { haversineMeters, classifyAlignment } = require("../utils/distance");
const { distanceToPolylineMeters, classifyTrackProximity } = require("../utils/geometry");
const { getLatestTrainPosition, resolveTrainPosition } = require("../services/trainTracking.service");
const { getRouteForTrain } = require("../services/trainRoute.service");

function roomFor(journeyId) {
  return `journey:${journeyId}`;
}

function journeyAccess(journeyId, userId) {
  const journey = db.prepare("SELECT * FROM journeys WHERE id = ?").get(journeyId);
  if (!journey) return null;
  if (journey.traveler_id === userId) return { journey, role: "traveler" };
  const isViewer = db.prepare("SELECT 1 FROM journey_viewers WHERE journey_id = ? AND viewer_id = ?").get(journeyId, userId);
  return isViewer ? { journey, role: "viewer" } : null;
}

function attachLocationSocket(io) {
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error("Missing auth token"));
      const payload = verifyToken(token);
      socket.userId = payload.sub;
      next();
    } catch (err) {
      next(new Error("Invalid auth token"));
    }
  });

  io.on("connection", (socket) => {
    socket.on("journey:join", ({ journeyId }, ack) => {
      const access = journeyAccess(journeyId, socket.userId);
      if (!access) return ack?.({ ok: false, error: "No access to this journey" });
      socket.join(roomFor(journeyId));
      ack?.({ ok: true, role: access.role });
    });

    socket.on("journey:leave", ({ journeyId }) => {
      socket.leave(roomFor(journeyId));
    });

    // Traveler's device pushes a real GPS fix.
    socket.on("location:update", async ({ journeyId, lat, lng, accuracyM, speedMps }, ack) => {
      const access = journeyAccess(journeyId, socket.userId);
      if (!access || access.role !== "traveler") {
        return ack?.({ ok: false, error: "Only the traveler's device can push location for this journey" });
      }
      if (typeof lat !== "number" || typeof lng !== "number") {
        return ack?.({ ok: false, error: "lat and lng must be numbers" });
      }

      const id = uuid();
      db.prepare(
        "INSERT INTO journey_locations (id, journey_id, lat, lng, accuracy_m, speed_mps) VALUES (?, ?, ?, ?, ?, ?)"
      ).run(id, journeyId, lat, lng, accuracyM ?? null, speedMps ?? null);

      let trainPosition = getLatestTrainPosition(access.journey.train_number);
      const staleMs = trainPosition ? Date.now() - new Date(trainPosition.recorded_at + "Z").getTime() : Infinity;
      if (!trainPosition || staleMs > 2 * 60 * 1000) {
       resolveTrainPosition(access.journey.train_number, journeyId).then(() => {}); // fire-and-forget refresh
         //refreshTrainPosition(access.journey.train_number).then(() => {}); // fire-and-forget refresh
      }

      let alignment = classifyAlignment(null);
      let distanceMeters = null;
      if (trainPosition) {
        distanceMeters = haversineMeters(lat, lng, trainPosition.lat, trainPosition.lng);
        alignment = classifyAlignment(distanceMeters);
      }

      let trackDistanceMeters = null;
      let trackProximity = classifyTrackProximity(null);
      const routeInfo = getRouteForTrain(access.journey.train_number);
      if (routeInfo) {
        const nearest = distanceToPolylineMeters(lat, lng, routeInfo.route);
        if (nearest) {
          trackDistanceMeters = nearest.distance;
          trackProximity = classifyTrackProximity(nearest.distance);
        }
      }

      const payload = {
        journeyId,
        lat,
        lng,
        accuracyM: accuracyM ?? null,
        speedMps: speedMps ?? null,
        recordedAt: new Date().toISOString(),
        trainPosition: trainPosition || null,
        distanceMeters,
        alignment,
        trackDistanceMeters,
        trackProximity,
      };

      io.to(roomFor(journeyId)).emit("location:broadcast", payload);
      ack?.({ ok: true });
    });
  });
}

module.exports = { attachLocationSocket };
