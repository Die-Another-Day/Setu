// src/services/trainRoute.service.js
//
// Looks up a train's real physical route — a sequence of [lat,lng] points
// tracing the stations it actually passes through — from a bundled dataset
// (src/data/train_routes.json, ~5,200 Indian Railways train routes derived
// from DataMeet's open railway data project). This is independent of the
// live train-tracking provider: even with no API key configured at all,
// the app can already show "here is this train's actual rail line" and
// measure a device's distance from it.
//
// Coverage note: the dataset is a snapshot, so a small number of newer or
// renumbered trains won't be found — getRouteForTrain returns null in that
// case rather than guessing a route.

const routes = require("../data/train_routes.json");

function getRouteForTrain(trainNumber) {
  if (!trainNumber) return null;
  const entry = routes[String(trainNumber).trim()];
  if (!entry) return null;
  return entry; // { name, from, to, route: [[lat,lng], ...] }
}

module.exports = { getRouteForTrain };
