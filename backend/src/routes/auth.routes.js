// src/routes/auth.routes.js
const express = require("express");
const bcrypt = require("bcryptjs");
const { v4: uuid } = require("uuid");
const db = require("../db");
const { signToken } = require("../utils/jwt");
const { requireAuth } = require("../middleware/auth.middleware");

const router = express.Router();

function isValidPhone(phone) {
  return typeof phone === "string" && /^\+?[0-9]{10,15}$/.test(phone.trim());
}

router.post("/signup", (req, res) => {
  const { name, phone, email, password } = req.body || {};
  if (!name || !phone || !password) {
    return res.status(400).json({ error: "name, phone and password are required" });
  }
  if (!isValidPhone(phone)) {
    return res.status(400).json({ error: "Enter a valid phone number (10-15 digits, optional +country code)" });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: "Password must be at least 8 characters" });
  }

  const existing = db.prepare("SELECT id FROM users WHERE phone = ?").get(phone.trim());
  if (existing) {
    return res.status(409).json({ error: "An account with this phone number already exists" });
  }

  const id = uuid();
  const passwordHash = bcrypt.hashSync(password, 12);
  db.prepare(
    "INSERT INTO users (id, name, phone, email, password_hash) VALUES (?, ?, ?, ?, ?)"
  ).run(id, name.trim(), phone.trim(), email ? email.trim() : null, passwordHash);

  const user = { id, name: name.trim(), phone: phone.trim(), email: email || null };
  const token = signToken(user);
  res.status(201).json({ token, user });
});

router.post("/login", (req, res) => {
  const { phone, password } = req.body || {};
  if (!phone || !password) {
    return res.status(400).json({ error: "phone and password are required" });
  }
  const row = db.prepare("SELECT * FROM users WHERE phone = ?").get(phone.trim());
  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    return res.status(401).json({ error: "Invalid phone number or password" });
  }
  const user = { id: row.id, name: row.name, phone: row.phone, email: row.email };
  const token = signToken(user);
  res.json({ token, user });
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.patch("/me", requireAuth, (req, res) => {
  const { name, email } = req.body || {};
  const current = db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
  const updated = {
    name: name && name.trim() ? name.trim() : current.name,
    email: email !== undefined ? (email ? email.trim() : null) : current.email,
  };
  db.prepare("UPDATE users SET name = ?, email = ? WHERE id = ?").run(updated.name, updated.email, req.user.id);
  res.json({ user: { id: req.user.id, phone: req.user.phone, ...updated } });
});

module.exports = router;
