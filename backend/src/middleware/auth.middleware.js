// src/middleware/auth.middleware.js
const { verifyToken } = require("../utils/jwt");
const db = require("../db");

function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: "Missing Authorization bearer token" });
  }
  try {
    const payload = verifyToken(token);
    const user = db.prepare("SELECT id, name, phone, email FROM users WHERE id = ?").get(payload.sub);
    if (!user) return res.status(401).json({ error: "User no longer exists" });
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

module.exports = { requireAuth };
