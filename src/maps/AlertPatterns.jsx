// Hidden SVG stripe patterns. Watch areas fill with url(#ww-stripe-<color>), so
// watches (stripes) read differently from warnings (solid) without the legend.
export const stripeId = (color) => `ww-stripe-${String(color).replace('#', '')}`;

export default function AlertPatterns({ colors = [] }) {
  const unique = [...new Set(colors)];
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <defs>
        {unique.map((c) => (
          <pattern key={c} id={stripeId(c)} patternUnits="userSpaceOnUse" width="8" height="8" patternTransform="rotate(45)">
            <rect width="8" height="8" fill={c} fillOpacity="0.1" />
            <rect width="3" height="8" fill={c} fillOpacity="0.55" />
          </pattern>
        ))}
      </defs>
    </svg>
  );
}
