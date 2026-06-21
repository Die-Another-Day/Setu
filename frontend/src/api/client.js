// src/api/client.js
const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:4000";

function getToken() {
  return localStorage.getItem("setu_token");
}

async function request(path, { method = "GET", body, auth = true } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (auth) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  signup: (payload) => request("/api/auth/signup", { method: "POST", body: payload, auth: false }),
  login: (payload) => request("/api/auth/login", { method: "POST", body: payload, auth: false }),
  me: () => request("/api/auth/me"),
  updateMe: (payload) => request("/api/auth/me", { method: "PATCH", body: payload }),

  listJourneys: () => request("/api/journeys"),
  createJourney: (payload) => request("/api/journeys", { method: "POST", body: payload }),
  stopJourney: (id) => request(`/api/journeys/${id}/stop`, { method: "POST" }),
  addViewer: (id, phone) => request(`/api/journeys/${id}/viewers`, { method: "POST", body: { phone } }),
  removeViewer: (id, viewerId) => request(`/api/journeys/${id}/viewers/${viewerId}`, { method: "DELETE" }),
  monitorJourney: (id) => request(`/api/journeys/${id}/monitor`),
  journeyLocations: (id) => request(`/api/journeys/${id}/locations`),
  journeyTrack: (id) => request(`/api/journeys/${id}/track`),

  registerHelper: (payload) => request("/api/helpers/register", { method: "POST", body: payload }),
  myHelperRecords: () => request("/api/helpers/mine"),
  deactivateHelper: (id) => request(`/api/helpers/${id}/deactivate`, { method: "POST" }),
  discoverHelpers: (journeyId) => request(`/api/helpers/discover/${journeyId}`),
  requestHelp: (payload) => request("/api/helpers/request", { method: "POST", body: payload }),

  notifications: () => request("/api/notifications"),
};

export { BASE_URL, getToken };
