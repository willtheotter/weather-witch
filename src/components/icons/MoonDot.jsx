/** The Moon at a phase angle (0 new, 180 full), lit side drawn, mirrored south of the equator. */
export default function MoonDot({ angle, size = 14, label, south = false }) {
  const r = 6;
  const k = Math.cos((angle * Math.PI) / 180); // 1 at new moon, −1 at full
  const waxing = angle < 180;
  const rx = Math.abs(k) * r;
  const limb = waxing ? 1 : 0;
  const terminator = waxing ? (k > 0 ? 0 : 1) : k > 0 ? 1 : 0;
  const lit = `M 7 1 A ${r} ${r} 0 0 ${limb} 7 13 A ${rx.toFixed(2)} ${r} 0 0 ${terminator} 7 1 Z`;
  return (
    <svg
      className="moon-dot"
      width={size}
      height={size}
      viewBox="0 0 14 14"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : 'true'}
      style={south ? { transform: 'scaleX(-1)' } : undefined}
    >
      <circle cx="7" cy="7" r={r} className="moon-dark" />
      <path d={lit} className="moon-lit" />
      <circle cx="7" cy="7" r={r} className="moon-rim" />
    </svg>
  );
}
