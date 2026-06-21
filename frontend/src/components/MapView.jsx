// src/components/MapView.jsx
import { useEffect, useMemo } from "react";
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from "react-leaflet";
import L from "leaflet";
import { distanceToPolylineMeters } from "../utils/geometry";

// Distinct, legible markers: a glowing amber pin for the traveler's device,
// a green locomotive badge for the train's last reported position.
function pinIcon(color, glyph, size = 36) {
  return L.divIcon({
    className: "",
    html: `<div class="map-pin" style="--pin-color:${color};width:${size}px;height:${size}px;">
      <span>${glyph}</span>
    </div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
  });
}

const deviceIcon = pinIcon("#F0A202", "📱");
const trainIcon = pinIcon("#2BA84A", "🚆", 40);
const trainEstimatedIcon = pinIcon("#7c5cff", "🧭", 40);

function FitBounds({ points }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], 12);
    } else {
      map.fitBounds(points, { padding: [50, 50] });
    }
  }, [JSON.stringify(points)]);
  return null;
}

export default function MapView({ deviceLocation, trainPosition, path = [], track = null }) {
  const points = [];
  if (deviceLocation) points.push([deviceLocation.lat, deviceLocation.lng]);
  if (trainPosition) points.push([trainPosition.lat, trainPosition.lng]);
  if (track?.route?.length) {
    points.push(track.route[0]);
    points.push(track.route[track.route.length - 1]);
  }

  const center = points[0] || [22.3072, 73.1812];

  // The real perpendicular line from the device's last fix to the nearest
  // point on the actual rail line — makes the "how far off the track" gap
  // visible rather than just stated as a number.
  const connector = useMemo(() => {
    if (!deviceLocation || !track?.route?.length) return null;
    let best = null;
    for (let i = 0; i < track.route.length - 1; i++) {
      const [latA, lngA] = track.route[i];
      const [latB, lngB] = track.route[i + 1];
      const metersPerDegLat = 111320;
      const metersPerDegLng = 111320 * Math.cos((latA * Math.PI) / 180);
      const px = (deviceLocation.lng - lngA) * metersPerDegLng;
      const py = (deviceLocation.lat - latA) * metersPerDegLat;
      const bx = (lngB - lngA) * metersPerDegLng;
      const by = (latB - latA) * metersPerDegLat;
      const segLenSq = bx * bx + by * by;
      let t = segLenSq > 0 ? (px * bx + py * by) / segLenSq : 0;
      t = Math.max(0, Math.min(1, t));
      const cLat = latA + t * (latB - latA);
      const cLng = lngA + t * (lngB - lngA);
      const d = Math.hypot((px - t * bx), (py - t * by));
      if (!best || d < best.d) best = { d, point: [cLat, cLng] };
    }
    return best?.point || null;
  }, [deviceLocation, track]);

  return (
    <div className="map-wrap">
      <MapContainer center={center} zoom={12} style={{ height: "100%", width: "100%" }} scrollWheelZoom>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
        />

        {/* The real physical rail line, rendered in the conventional
            cartographic "ladder" style: a solid bed line plus a dashed
            tie pattern on top, so it visually reads as track, not a route
            arrow. */}
        {track?.route?.length > 1 && (
          <>
            <Polyline positions={track.route} pathOptions={{ color: "#5b6d87", weight: 5, opacity: 0.9 }} />
            <Polyline
              positions={track.route}
              pathOptions={{ color: "#e8e2d2", weight: 2, opacity: 0.95, dashArray: "1,9" }}
            />
          </>
        )}

        {/* The traveler's actual recorded path this journey */}
        {path.length > 1 && (
          <Polyline positions={path} pathOptions={{ color: "#F0A202", weight: 3, opacity: 0.55, dashArray: "6,6" }} />
        )}

        {/* The real gap between device fix and nearest point on the track */}
        {connector && deviceLocation && (
          <Polyline
            positions={[[deviceLocation.lat, deviceLocation.lng], connector]}
            pathOptions={{ color: "#D6402E", weight: 2, opacity: 0.8, dashArray: "3,6" }}
          />
        )}

        {deviceLocation && (
          <Marker position={[deviceLocation.lat, deviceLocation.lng]} icon={deviceIcon}>
            <Popup>Traveler's device — last GPS fix</Popup>
          </Marker>
        )}
        {trainPosition && (
          <Marker 
	    position={[trainPosition.lat, trainPosition.lng]} 
	    icon={trainPosition.source === "crowd_estimate" ? trainEstimatedIcon : trainIcon}
            >
	    <Popup>
	      {trainPosition.source === "crowd_estimate"
	        ? trainPosition.note || "Estimated from other travelers/helpers sharing location on this train"
        	: `Train last reported${trainPosition.last_station ? ` near ${trainPosition.last_station}` : ""}`}
            </Popup>
          </Marker>
        )}
        <FitBounds points={points} />
      </MapContainer>

      <div className="map-legend">
        <span><i className="legend-swatch" style={{ background: "#F0A202", borderRadius: "50%" }} /> Device</span>
        <span><i className="legend-swatch" style={{ background: "#2BA84A", borderRadius: "50%" }} /> Train</span>
        {track?.route?.length > 1 && (
          <span><i className="legend-swatch" style={{ background: "#e8e2d2" }} /> Rail line</span>
        )}
        {connector && <span><i className="legend-swatch" style={{ background: "#D6402E" }} /> Gap to track</span>}
      </div>
    </div>
  );
}

