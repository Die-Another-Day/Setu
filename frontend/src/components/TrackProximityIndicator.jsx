// src/components/TrackProximityIndicator.jsx
export default function TrackProximityIndicator({ proximity, distanceMeters }) {
  const status = proximity?.status || "unknown";
  const label = proximity?.label || "Track distance unknown";
  const distanceText =
    distanceMeters != null
      ? distanceMeters < 1000
        ? `${Math.round(distanceMeters)} m from the rail line`
        : `${(distanceMeters / 1000).toFixed(1)} km from the rail line`
      : null;

  return (
    <span className={`signal ${status}`}>
      <span className="signal-dot" aria-hidden="true" />
      {label}
      {distanceText && <span style={{ color: "var(--slate-soft)" }}>· {distanceText}</span>}
    </span>
  );
}
