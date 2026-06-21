// src/index.js
require("dotenv").config();
const express = require("express");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");
const rateLimit = require("express-rate-limit");

const authRoutes = require("./routes/auth.routes");
const { router: journeyRoutes } = require("./routes/journey.routes");
const helperRoutes = require("./routes/helper.routes");
const notificationRoutes = require("./routes/notification.routes");
const { attachLocationSocket } = require("./sockets/location.socket");

const app = express();
const server = http.createServer(app);

const ORIGINS = (process.env.CORS_ORIGINS || "http://localhost:5173").split(",").map((s) => s.trim());

app.use(cors({ origin: ORIGINS, credentials: true }));
app.use(express.json({ limit: "1mb" }));

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, standardHeaders: true });
app.use("/api/auth/login", authLimiter);
app.use("/api/auth/signup", authLimiter);

app.get("/api/health", (req, res) => res.json({ ok: true, service: "setu-backend", time: new Date().toISOString() }));

app.use("/api/auth", authRoutes);
app.use("/api/journeys", journeyRoutes);
app.use("/api/helpers", helperRoutes);
app.use("/api/notifications", notificationRoutes);

app.use((req, res) => res.status(404).json({ error: "Not found" }));
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

const io = new Server(server, { cors: { origin: ORIGINS, credentials: true } });
attachLocationSocket(io);

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`Setu backend listening on :${PORT}`);
});
