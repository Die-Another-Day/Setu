// src/db/migrate.js
// Creates the full schema for Setu. Run with: npm run migrate
const path = require("path");
const fs = require("fs");
const { DatabaseSync } = require("node:sqlite");

const DB_PATH = process.env.DB_PATH || path.join(__dirname, "..", "..", "data", "setu.db");
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS journeys (
  id TEXT PRIMARY KEY,
  traveler_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  train_number TEXT NOT NULL,
  train_name TEXT,
  coach_number TEXT,
  seat_number TEXT,
  origin_station TEXT,
  destination_station TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','stopped','completed')),
  started_at TEXT DEFAULT (datetime('now')),
  stopped_at TEXT
);

CREATE TABLE IF NOT EXISTS journey_locations (
  id TEXT PRIMARY KEY,
  journey_id TEXT NOT NULL REFERENCES journeys(id) ON DELETE CASCADE,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  accuracy_m REAL,
  speed_mps REAL,
  recorded_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_journey_locations_journey ON journey_locations(journey_id, recorded_at DESC);

CREATE TABLE IF NOT EXISTS train_positions (
  id TEXT PRIMARY KEY,
  train_number TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  last_station TEXT,
  next_station TEXT,
  delay_minutes INTEGER,
  source TEXT NOT NULL DEFAULT 'unavailable',
  note TEXT,
  recorded_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_train_positions_train ON train_positions(train_number, recorded_at DESC);

CREATE TABLE IF NOT EXISTS journey_viewers (
  id TEXT PRIMARY KEY,
  journey_id TEXT NOT NULL REFERENCES journeys(id) ON DELETE CASCADE,
  viewer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  added_at TEXT DEFAULT (datetime('now')),
  UNIQUE(journey_id, viewer_id)
);

CREATE TABLE IF NOT EXISTS helpers (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  train_number TEXT NOT NULL,
  coach_number TEXT,
  seat_number TEXT,
  contact_number TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  lat REAL,
  lng REAL,
  updated_at TEXT DEFAULT (datetime('now')),
  UNIQUE(user_id, train_number)
);
CREATE INDEX IF NOT EXISTS idx_helpers_train ON helpers(train_number, is_active);

CREATE TABLE IF NOT EXISTS helper_requests (
  id TEXT PRIMARY KEY,
  journey_id TEXT NOT NULL REFERENCES journeys(id) ON DELETE CASCADE,
  requester_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  helper_id TEXT NOT NULL REFERENCES helpers(id) ON DELETE CASCADE,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','acknowledged','resolved')),
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  payload TEXT NOT NULL,
  read_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at DESC);
`);

console.log("Migration complete. Database at:", DB_PATH);
db.close();
