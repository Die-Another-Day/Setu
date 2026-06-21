// src/routes/notification.routes.js
const express = require("express");
const db = require("../db");
const { requireAuth } = require("../middleware/auth.middleware");

const router = express.Router();

router.get("/", requireAuth, (req, res) => {
  const rows = db
    .prepare("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50")
    .all(req.user.id);
  res.json({ notifications: rows.map((r) => ({ ...r, payload: JSON.parse(r.payload) })) });
});

router.post("/:id/read", requireAuth, (req, res) => {
  const row = db.prepare("SELECT * FROM notifications WHERE id = ? AND user_id = ?").get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: "Notification not found" });
  db.prepare("UPDATE notifications SET read_at = datetime('now') WHERE id = ?").run(row.id);
  res.json({ ok: true });
});

module.exports = router;
