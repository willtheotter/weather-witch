// Weather Witch's one line-icon set: 24×24, a 1.75px round stroke in the
// current text color, so icons follow the theme and stay crisp at any size.
// Each icon is a list of SVG path strings.

// A cloud filling the lower box, and the same cloud raised 3px to leave room
// for rain, snow or lightning underneath.
const CLOUD = 'M7.5 18.5h9.5a4 4 0 0 0 0-8h-.3A5.5 5.5 0 0 0 6 11.5a3.5 3.5 0 0 0 1.5 7z';
const CLOUD_UP = 'M7.5 15.5h9.5a4 4 0 0 0 0-8h-.3A5.5 5.5 0 0 0 6 8.5a3.5 3.5 0 0 0 1.5 7z';
// A smaller cloud, low and right, for sun-behind-cloud icons.
const SMALL_CLOUD = 'M9 20h8a3.5 3.5 0 0 0 0-7h-.2A4.8 4.8 0 0 0 7.5 14a3 3 0 0 0 1.5 6z';
// The part of a small sun (center 8,8) that shows above that cloud.
const PEEK_SUN = ['M7.5 10.95A3 3 0 1 1 10.95 7.5', 'M2 8h1.5', 'M3.76 3.76l1.06 1.06', 'M8 2v1.5', 'M12.24 3.76l-1.06 1.06'];
const PEEK_MOON = 'M12 9A4.5 4.5 0 1 1 6.5 3.5 3.5 3.5 0 0 0 12 9z';
const flake = (x, y) => `M${x} ${y - 1.1}v2.2M${x - 0.95} ${y - 0.55}l1.9 1.1M${x - 0.95} ${y + 0.55}l1.9-1.1`;

export const ICONS = {
  sun: [
    'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8z',
    'M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  ],
  moon: ['M20 14.5A8.5 8.5 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z'],
  'partly-day': [...PEEK_SUN, SMALL_CLOUD],
  'partly-night': [PEEK_MOON, SMALL_CLOUD],
  cloud: [CLOUD],
  fog: ['M3 8h13M6 12h15M3 16h15M8 20h10'],
  drizzle: [CLOUD_UP, 'M8 19v.01M12 19v.01M16 19v.01M10 21.5v.01M14 21.5v.01'],
  rain: [CLOUD_UP, 'M8.5 18.5l-1 3M12.5 18.5l-1 3M16.5 18.5l-1 3'],
  sleet: [CLOUD_UP, 'M8.5 18.5l-1 3M16.5 18.5l-1 3', flake(12, 20)],
  snow: [CLOUD_UP, flake(8.5, 19.5), flake(15.5, 19.5), flake(12, 22)],
  thunder: [CLOUD_UP, 'M12.5 16l-2 3.5h3l-2 3.5'],
  star: ['M12 3.5l2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.9l-5.25 2.7 1-5.8L3.5 9.7l5.9-.9z'],
  alert: ['M12 3.5L2.5 20h19z', 'M12 10v4.5M12 17.25v.01'],
  check: ['M5 12.5l4.5 4.5L19 7.5'],
};

const attrs = 'fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"';

/** An icon as an SVG string, for places that take HTML (map markers). */
export function iconSvg(name, size = 16) {
  const paths = (ICONS[name] ?? []).map((d) => `<path d="${d}"/>`).join('');
  return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" ${attrs} aria-hidden="true">${paths}</svg>`;
}

/**
 * A line icon. Decorative unless `label` is given; `filled` fills the shape
 * (a saved star). Size is in CSS pixels and defaults to the text size.
 */
export default function Icon({ name, size = '1.2em', label, filled = false, className }) {
  const paths = ICONS[name];
  if (!paths) return null;
  return (
    <svg
      className={className ? `icon ${className}` : 'icon'}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : 'true'}
      focusable="false"
    >
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
