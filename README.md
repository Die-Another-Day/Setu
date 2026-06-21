# Setu — Co-traveler Safety Network

A real, working application for the problem stated: a traveler shares their **live device GPS** and **train number** with chosen family/friends; viewers can check the traveler's position against the train's last known position, and reach a fellow passenger ("helper") on the same train if the traveler goes quiet.

This is a runnable full-stack system, not a mockup:

- **Backend**: Node.js + Express + Socket.IO, SQLite (Node's built-in `node:sqlite`, zero native build step), JWT auth, bcrypt password hashing, rate-limited auth endpoints.
- **Frontend**: React + Vite, installable as a **PWA** (works on Android, iOS, Windows, macOS, Linux — anywhere with a modern browser), Leaflet maps (OpenStreetMap, no API key needed), Socket.IO client for live updates.
- **Real-time**: traveler's device streams `navigator.geolocation.watchPosition` fixes over a WebSocket; every viewer in that journey's room gets the update pushed instantly, no polling.
- **Helper network**: volunteers register per train; the app ranks them by real haversine distance to the traveler's last known point and lets a worried viewer fire off a help request.

## What's real vs. what needs a key from you

| Capability | Status |
|---|---|
| Signup/login, JWT sessions, password hashing | Fully real |
| Journey creation, sharing, stopping | Fully real |
| **Device GPS** live tracking & broadcast | Fully real — uses actual browser/phone GPS |
| Distance/alignment math (haversine) | Fully real |
| Helper registration & nearby-helper ranking | Fully real |
| Notifications (in-app, persisted) | Fully real |
| **Live train position** | **Real, with one important honesty note.** Indian Railways doesn't publish continuous GPS coordinates — it reports **station check-ins** (last station crossed, delay in minutes). So this feature is real but it moves station-to-station, not as a smooth gliding dot. `backend/src/services/trainTracking.service.js` includes a working **free-tier path**: a RapidAPI Indian-railways live-status API → looked up against a bundled real dataset of ~8,700 Indian Railways stations with coordinates (`backend/src/data/stations.json`, sourced from DataMeet's open railway data project) → plotted at that station's real lat/lng. Setup is 3 steps, see below. If no provider is configured, it reports "unavailable" rather than inventing a position. |
| **Rail track geometry & device-to-track distance** | **Real, and works even without any API key.** `backend/src/data/train_routes.json` bundles ~5,200 real Indian Railways train routes (from the same DataMeet open-data project) as actual point-by-point geometry. The map draws this as the real rail line, and the backend/frontend both compute real point-to-polyline distance (standard segment-projection math, not approximated) from the traveler's last GPS fix to that line — surfaced as a second signal lamp alongside the train-position one. Thresholds: ≤300m "right on the line," ≤1500m "within GPS error margin," beyond that "well off the line" — chosen because GPS-in-motion plus this geometry's own resolution both carry real error in roughly that 200m–1.5km band, which is the range you flagged. |

### Configuring live train tracking (free tier)

1. Create a free account at [rapidapi.com](https://rapidapi.com/).
2. On the RapidAPI marketplace, search for an Indian Railways live-status API (e.g. "Indian Railway IRCTC") and subscribe to its free plan — free tiers typically cap you at a modest number of requests/month, which is fine for personal/demo use.
3. In `backend/.env`, set:
   ```
   TRAIN_API_PROVIDER=rapidapi_irctc
   TRAIN_API_KEY=your-rapidapi-key
   TRAIN_API_HOST=indian-railway-irctc.p.rapidapi.com
   ```
4. Restart the backend. Open a journey's monitor screen — the train marker should appear at the last station the train checked into.

**If it errors with "Unrecognized response shape":** RapidAPI listings occasionally rename their JSON fields. The error message prints the actual field names the provider sent back — open `parseStatusResponse()` in `trainTracking.service.js` and adjust the 3 field lookups to match. This is a five-line fix, not a redesign, because the rest of the app only depends on the normalized `{ lat, lng, lastStation, nextStation, delayMinutes }` shape that function returns.

**Why it jumps instead of glides:** the underlying data is "train was at station X as of the last report," refreshed roughly every 2 minutes by this app. Between two stations, the marker stays put at the last confirmed one — that's an honest reflection of what's actually known, not a rendering limitation.
| SMS/voice calling | The UI uses `tel:` links (opens the real phone dialer with the helper's real number). Programmatic SMS/call dispatch needs a provider like Twilio — add credentials and a small `notifications` service if you want that. |
| Native Android/iOS/Windows binaries | Not buildable in this environment (needs Xcode/Android Studio/code signing). The PWA installs on all of those platforms from the same codebase — see below. |

## Run it locally

### Backend
```bash
cd backend
cp .env.example .env
# put a real random value in JWT_SECRET inside .env:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
npm install
npm run migrate
npm start
# -> http://localhost:4000
```

### Frontend
```bash
cd frontend
cp .env.example .env   # VITE_API_URL=http://localhost:4000
npm install
npm run dev
# -> http://localhost:5173
```

Open two browser profiles (or one normal + one incognito) to simulate a traveler and a viewer signing up with different phone numbers.

**Note:** live GPS only works over `https://` or `http://localhost` — browsers block geolocation on plain HTTP from a remote host. Deploy behind HTTPS (see below).

## Deploy with Docker

```bash
cd backend && cp .env.example .env   # set JWT_SECRET
cd ..
PUBLIC_API_URL=https://api.yourdomain.com docker compose up --build -d
```

This runs the API on `:4000` and the built frontend behind nginx on `:8080`. Put both behind a reverse proxy (Caddy/Nginx/Traefik) with real TLS certificates — geolocation requires HTTPS.

## Installing as a cross-platform app (PWA)

Once deployed behind HTTPS:
- **Android (Chrome)**: visit the site → menu → "Install app". Gets a real home-screen icon, full-screen window, and background-capable service worker.
- **iOS (Safari)**: Share → "Add to Home Screen".
- **Windows/macOS/Linux (Chrome/Edge)**: address-bar install icon → "Install Setu".

This is the same single codebase running natively-installed on every platform, instead of maintaining four separate native projects for an MVP — the better engineering trade-off until usage justifies native builds.

## What's new in this update

- **Map**: switched to CARTO's free dark basemap tiles, added the real rail-line geometry rendered in a railway-cartography "ladder" style (solid bed + dashed ties), a live device-to-track distance signal, a red dashed connector line showing the actual gap between the device fix and the nearest point on the line, and an on-map legend.
- **Visual design**: animated signal-lamp pulse in the topbar, gradient/glow buttons, hover-lift ticket cards with entrance animation, a stat strip on the dashboard, glassmorphism topbar — all built on the original signal-lamp/departure-board design language rather than generic defaults.
- **Track distance** is genuinely computed (point-to-polyline projection), not estimated — see the "Architecture notes" section below for exact thresholds and reasoning.

## Architecture notes

- `backend/src/db/migrate.js` — full schema: users, journeys, journey_locations, train_positions, journey_viewers, helpers, helper_requests, notifications.
- `backend/src/sockets/location.socket.js` — the dual-tracking real-time core: persists every device fix, refreshes train position if stale (>2 min), computes alignment, and broadcasts to the journey's room.
- `backend/src/utils/distance.js` — haversine distance + alignment thresholds (≤800m aligned, ≤3km uncertain, beyond diverged) — chosen generously because both GPS-in-motion and rail telemetry carry real-world error margins.
- `frontend/src/hooks/useDeviceLocationBroadcast.js` — the traveler-side GPS streaming hook; this is the only place real coordinates originate from.

## Security baseline already in place

- Passwords hashed with bcrypt (cost 12), never logged or returned.
- JWT-based auth, 30-day expiry, verified on every protected REST call and every socket connection.
- Per-journey access control: only the traveler or explicitly added viewers can read a journey's location, history, or helper list.
- Rate limiting on login/signup.
- No dummy/fabricated data anywhere — train position is either real (from a configured provider) or explicitly marked unavailable.

## Suggested next hardening steps for production

- Move from SQLite to Postgres if you expect concurrent write load beyond a few hundred simultaneous travelers (the data access layer is a thin wrapper — swapping is a `db/index.js` change, not a route rewrite).
- Add refresh tokens / token revocation if you need to support remote logout.
- Add a real SMS/voice provider for helper-request delivery instead of relying on `tel:` links.
- Add server-side push notifications (e.g. Web Push) so viewers get alerted even when the tab isn't open.
