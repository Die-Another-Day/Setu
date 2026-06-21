// src/components/SignalIndicator.jsx
export default function SignalIndicator({ alignment, distanceMeters }) {
  const status = alignment?.status || "unknown";
  const label = alignment?.label || "Status unknown";
  const distanceText =
    distanceMeters != null
      ? distanceMeters < 1000
        ? `${Math.round(distanceMeters)} m from train`
        : `${(distanceMeters / 1000).toFixed(1)} km from train`
      : null;

  return (
    <span className={`signal ${status}`}>
      <span className="signal-dot" aria-hidden="true" />
      {label}
      {distanceText && <span style={{ color: "var(--slate-soft)" }}>· {distanceText}</span>}
    </span>
  );
}
