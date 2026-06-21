// src/db/index.js
//
// Uses Node's built-in node:sqlite (stable as of Node 22.5+, marked
// experimental in console output but fully functional) so the project
// needs zero native compilation step — npm install just works on any
// machine with Node 18+/22+, with no node-gyp/build-tools requirement.
const path = require("path");
const fs = require("fs");
const { DatabaseSync } = require("node:sqlite");

const DB_PATH = process.env.DB_PATH || path.join(__dirname, "..", "..", "data", "setu.db");
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const sqliteDb = new DatabaseSync(DB_PATH);
sqliteDb.exec("PRAGMA journal_mode = WAL;");
sqliteDb.exec("PRAGMA foreign_keys = ON;");

// Thin wrapper exposing a better-sqlite3-like `.prepare(sql).run/get/all`
// surface, since that API shape is used throughout the route files.
const db = {
  prepare(sql) {
    const stmt = sqliteDb.prepare(sql);
    return {
      run: (...params) => stmt.run(...params),
      get: (...params) => stmt.get(...params),
      all: (...params) => stmt.all(...params),
    };
  },
  exec(sql) {
    return sqliteDb.exec(sql);
  },
  close() {
    return sqliteDb.close();
  },
};

module.exports = db;
