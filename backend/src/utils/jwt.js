// src/utils/jwt.js
const jwt = require("jsonwebtoken");

const SECRET = process.env.JWT_SECRET;
if (!SECRET) {
  throw new Error(
    "JWT_SECRET is not set. Create backend/.env from .env.example and set a strong random JWT_SECRET before starting the server."
  );
}

function signToken(user) {
  return jwt.sign({ sub: user.id, phone: user.phone }, SECRET, { expiresIn: "30d" });
}

function verifyToken(token) {
  return jwt.verify(token, SECRET);
}

module.exports = { signToken, verifyToken };
