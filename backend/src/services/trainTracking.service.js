// src/services/trainTracking.service.js
//
// Live train position requires a real upstream data source. Indian Railways
// does not expose continuous GPS-style coordinates publicly — what actually
// exists is STATION-LEVEL reporting: "train last checked in at station X,
// running Y minutes late". This module is honest about that: it fetches the
// last/next reported station from a real provider, looks up that station's
// real coordinates from a bundled open dataset (src/data/stations.json,
// ~8,700 Indian Railways stations from DataMeet's open railway data
// project), and stores THAT as the train's position. It will not draw a
// continuously-moving dot — it will jump station to station as the feed
// updates, which is what the underlying data actually supports.
//
// To go live with the free tier:
//   1. Create a free RapidAPI account: https://rapidapi.com/
//   2. Subscribe to the free plan of an Indian Railways live-status API,
//      e.g. "Indian Railway IRCTC" (search RapidAPI for it) — free tier
//      gives a limited number of requests/month, enough for personal/demo use.
//   3. Copy your RapidAPI key into backend/.env:
//        TRAIN_API_PROVIDER=rapidapi_irctc
//        TRAIN_API_KEY=your-rapidapi-key
//        TRAIN_API_HOST=indian-railway-irctc.p.rapidapi.com
//
// RapidAPI listings change their exact response field names over time —
// if refreshTrainPosition() throws "Unrecognized response shape", open the
// logged raw response and adjust the field names in parseStatusResponse()
// below to match. That is a 5-line edit, not a redesign.
const { computeCrowdEstimate } = require("./crowdEstimate.service");
const { v4: uuid } = require("uuid");
const db = require("../db");
const stations = require("../data/stations.json");

function lookupStation(code) {
  if (!code) return null;
  const hit = stations[code.trim().toUpperCase()];
  return hit ? { code: code.trim().toUpperCase(), ...hit } : null;
}

function todayYYYYMMDD() {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
}

function parseStatusResponse(data) {
  // Different RapidAPI Indian-railway listings name fields slightly
  // differently. Try the common shapes before giving up.
  const lastCode =
    data.last_station_code || data.current_station_code || data.lastStationCode || data?.current_station?.code;
  const nextCode = data.next_station_code || data.nextStationCode || data?.next_station?.code;
  const delay = data.delay_minutes ?? data.delayInMinutes ?? data.delay ?? null;

  if (!lastCode) {
    throw new Error(
      "Unrecognized response shape from train status provider — see trainTracking.service.js parseStatusResponse(). Raw keys: " +
        Object.keys(data).join(", ")
    );
  }
  return { lastCode, nextCode, delay };
}

async function fetchFromRapidApiIrctc(trainNumber) {
  const apiKey = process.env.TRAIN_API_KEY;
  const host = process.env.TRAIN_API_HOST || "indian-railway-irctc.p.rapidapi.com";
  if (!apiKey) {
    throw new Error("TRAIN_API_KEY must be set for the rapidapi_irctc provider");
  }
  const url = `https://${host}/api/trains/v1/train/status?departure_date=${todayYYYYMMDD()}&train_number=${encodeURIComponent(
    trainNumber
  )}&isH5=true&client=web`;

  const res = await fetch(url, {
    headers: {
      "X-RapidAPI-Key": apiKey,
      "X-RapidAPI-Host": host,
    },
  });
  if (!res.ok) {
    throw new Error(`Train provider responded with ${res.status}`);
  }
  const data = await res.json();
  const { lastCode, nextCode, delay } = parseStatusResponse(data);

  const lastStation = lookupStation(lastCode);
  const nextStation = lookupStation(nextCode);
  if (!lastStation) {
    throw new Error(`Provider reported station code "${lastCode}" which is not in the bundled stations dataset`);
  }

  return {
    lat: lastStation.lat,
    lng: lastStation.lng,
    lastStation: lastStation.name,
    nextStation: nextStation?.name ?? null,
    delayMinutes: delay,
  };
}

async function fetchFromRailRadar(trainNumber) {
  // Kept as a second adapter shape for any provider that DOES return raw
  // lat/lng directly (some commercial GPS-on-locomotive feeds do).
  const baseUrl = process.env.TRAIN_API_BASE_URL;
  const apiKey = process.env.TRAIN_API_KEY;
  if (!baseUrl || !apiKey) {
    throw new Error("TRAIN_API_BASE_URL and TRAIN_API_KEY must be set for the railradar provider");
  }
  const url = `${baseUrl.replace(/\/$/, "")}/trains/${encodeURIComponent(trainNumber)}/live`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${apiKey}` } });
  if (!res.ok) {
    throw new Error(`Train provider responded with ${res.status}`);
  }
  const data = await res.json();
  return {
    lat: data.latitude,
    lng: data.longitude,
    lastStation: data.last_station_name ?? null,
    nextStation: data.next_station_name ?? null,
    delayMinutes: data.delay_minutes ?? null,
  };
}

const PROVIDERS = {
  rapidapi_irctc: fetchFromRapidApiIrctc,
  railradar: fetchFromRailRadar,
};

async function refreshTrainPosition(trainNumber) {
  const providerName = process.env.TRAIN_API_PROVIDER;
  const provider = providerName ? PROVIDERS[providerName] : null;

  if (!provider) {
    return {
      available: false,
      reason: providerName
        ? `Unknown TRAIN_API_PROVIDER "${providerName}"`
        : "No TRAIN_API_PROVIDER configured — set TRAIN_API_PROVIDER and TRAIN_API_KEY in backend/.env to enable live train positions",
    };
  }

  try {
    const result = await provider(trainNumber);
    const id = uuid();
    db.prepare(
      `INSERT INTO train_positions (id, train_number, lat, lng, last_station, next_station, delay_minutes, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, trainNumber, result.lat, result.lng, result.lastStation, result.nextStation, result.delayMinutes, providerName);
    return { available: true, ...result, source: providerName };
  } catch (err) {
    return { available: false, reason: err.message };
  }
}


async function resolveTrainPosition(trainNumber, excludeJourneyId) {
  const official = await refreshTrainPosition(trainNumber);
  if (official.available) return official;

  const crowd = computeCrowdEstimate(trainNumber, excludeJourneyId);
  if (!crowd) {
    return {
      available: false,
      reason: `${official.reason} — and no other travelers or helpers are currently sharing a location on this train to estimate from`,
    };
  }

  const note = `Estimated from ${crowd.travelerCount} traveler(s) and ${crowd.helperCount} helper(s) currently sharing a location on this train`;
  const id = uuid();
  db.prepare(
    `INSERT INTO train_positions (id, train_number, lat, lng, last_station, next_station, delay_minutes, source, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, trainNumber, crowd.lat, crowd.lng, null, null, null, "crowd_estimate", note);

  return {
    available: true,
    lat: crowd.lat,
    lng: crowd.lng,
    lastStation: null,
    nextStation: null,
    delayMinutes: null,
    source: "crowd_estimate",
    note,
  };
}


function getLatestTrainPosition(trainNumber) {
  const row = db
    .prepare("SELECT * FROM train_positions WHERE train_number = ? ORDER BY recorded_at DESC LIMIT 1")
    .get(trainNumber);
  if (!row) return null;
  return row;
}

//module.exports = { refreshTrainPosition, getLatestTrainPosition };
module.exports = { refreshTrainPosition, resolveTrainPosition, getLatestTrainPosition };
