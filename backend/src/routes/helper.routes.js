// src/routes/helper.routes.js
const express = require("express");
const { v4: uuid } = require("uuid");
const db = require("../db");
const { requireAuth } = require("../middleware/auth.middleware");
const { haversineMeters } = require("../utils/distance");
const { journeyWithAccessCheck } = require("./journey.routes");

const router = express.Router();

// Register (or update) myself as a helper for a specific train
router.post("/register", requireAuth, (req, res) => {
  const { trainNumber, coachNumber, seatNumber, contactNumber, lat, lng } = req.body || {};
  if (!trainNumber || !trainNumber.trim() || !contactNumber || !contactNumber.trim()) {
    return res.status(400).json({ error: "trainNumber and contactNumber are required" });
  }
  const existing = db
    .prepare("SELECT id FROM helpers WHERE user_id = ? AND train_number = ?")
    .get(req.user.id, trainNumber.trim());

  if (existing) {
    db.prepare(
      `UPDATE helpers SET coach_number = ?, seat_number = ?, contact_number = ?, is_active = 1,
       lat = ?, lng = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(coachNumber || null, seatNumber || null, contactNumber.trim(), lat ?? null, lng ?? null, existing.id);
    return res.json({ helper: db.prepare("SELECT * FROM helpers WHERE id = ?").get(existing.id) });
  }

  const id = uuid();
  db.prepare(
    `INSERT INTO helpers (id, user_id, train_number, coach_number, seat_number, contact_number, lat, lng)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, req.user.id, trainNumber.trim(), coachNumber || null, seatNumber || null, contactNumber.trim(), lat ?? null, lng ?? null);
  res.status(201).json({ helper: db.prepare("SELECT * FROM helpers WHERE id = ?").get(id) });
});

// Stand down as a helper (e.g. journey ended)
router.post("/:id/deactivate", requireAuth, (req, res) => {
  const helper = db.prepare("SELECT * FROM helpers WHERE id = ?").get(req.params.id);
  if (!helper) return res.status(404).json({ error: "Helper record not found" });
  if (helper.user_id !== req.user.id) return res.status(403).json({ error: "Not your helper record" });
  db.prepare("UPDATE helpers SET is_active = 0 WHERE id = ?").run(helper.id);
  res.json({ ok: true });
});

// My own helper registrations
router.get("/mine", requireAuth, (req, res) => {
  const helpers = db.prepare("SELECT * FROM helpers WHERE user_id = ? ORDER BY updated_at DESC").all(req.user.id);
  res.json({ helpers });
});

// Discover helpers for a journey: same train, ranked by distance to the
// traveler's last known device location (if available).
router.get("/discover/:journeyId", requireAuth, (req, res) => {
  const { journey, allowed } = journeyWithAccessCheck(req.params.journeyId, req.user.id);
  if (!journey) return res.status(404).json({ error: "Journey not found" });
  if (!allowed) return res.status(403).json({ error: "You do not have access to this journey" });

  const candidates = db
    .prepare(
      `SELECT h.*, u.name AS helper_name FROM helpers h
       JOIN users u ON u.id = h.user_id
       WHERE h.train_number = ? AND h.is_active = 1 AND h.user_id != ?`
    )
    .all(journey.train_number, journey.traveler_id);

  const lastLocation = db
    .prepare("SELECT lat, lng FROM journey_locations WHERE journey_id = ? ORDER BY recorded_at DESC LIMIT 1")
    .get(journey.id);

  const ranked = candidates
    .map((h) => {
      const distanceMeters =
        lastLocation && h.lat != null && h.lng != null
          ? haversineMeters(lastLocation.lat, lastLocation.lng, h.lat, h.lng)
          : null;
      return {
        id: h.id,
        name: h.helper_name,
        contactNumber: h.contact_number,
        coachNumber: h.coach_number,
        seatNumber: h.seat_number,
        distanceMeters,
      };
    })
    .sort((a, b) => {
      if (a.distanceMeters == null) return 1;
      if (b.distanceMeters == null) return -1;
      return a.distanceMeters - b.distanceMeters;
    });

  res.json({ helpers: ranked });
});

// Ask a helper to check on the traveler
router.post("/request", requireAuth, (req, res) => {
  const { journeyId, helperId, message } = req.body || {};
  const { journey, allowed } = journeyWithAccessCheck(journeyId, req.user.id);
  if (!journey) return res.status(404).json({ error: "Journey not found" });
  if (!allowed) return res.status(403).json({ error: "You do not have access to this journey" });

  const helper = db.prepare("SELECT * FROM helpers WHERE id = ?").get(helperId);
  if (!helper) return res.status(404).json({ error: "Helper not found" });

  const id = uuid();
  db.prepare(
    "INSERT INTO helper_requests (id, journey_id, requester_id, helper_id, message) VALUES (?, ?, ?, ?, ?)"
  ).run(id, journey.id, req.user.id, helper.id, message || null);

  db.prepare("INSERT INTO notifications (id, user_id, type, payload) VALUES (?, ?, 'helper_request', ?)").run(
    uuid(),
    helper.user_id,
    JSON.stringify({ requestId: id, journeyId: journey.id, message: message || null })
  );

  res.status(201).json({ request: db.prepare("SELECT * FROM helper_requests WHERE id = ?").get(id) });
});

router.post("/requests/:id/ack", requireAuth, (req, res) => {
  const request = db.prepare("SELECT * FROM helper_requests WHERE id = ?").get(req.params.id);
  if (!request) return res.status(404).json({ error: "Request not found" });
  const helper = db.prepare("SELECT * FROM helpers WHERE id = ?").get(request.helper_id);
  if (!helper || helper.user_id !== req.user.id) return res.status(403).json({ error: "Not your request to acknowledge" });
  db.prepare("UPDATE helper_requests SET status = 'acknowledged' WHERE id = ?").run(request.id);
  res.json({ ok: true });
});

module.exports = router;
