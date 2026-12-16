// Piecewise-linear color scales for map overlays. Values are in metric units.

const SCALES = {
  temperature: [
    [-25, [120, 70, 180, 0.75]],
    [-10, [70, 110, 210, 0.7]],
    [0, [90, 170, 220, 0.65]],
    [10, [110, 200, 170, 0.6]],
    [20, [240, 215, 110, 0.62]],
    [30, [240, 150, 70, 0.68]],
    [40, [215, 60, 55, 0.75]],
  ],
  precipitation: [
    [0, [0, 0, 0, 0]],
    [0.1, [120, 190, 240, 0.45]],
    [1, [70, 140, 230, 0.65]],
    [4, [60, 90, 210, 0.75]],
    [10, [200, 80, 200, 0.85]],
  ],
  smoke: [
    [0, [0, 0, 0, 0]],
    [12, [200, 200, 160, 0.25]],
    [35, [230, 200, 90, 0.5]],
    [55, [235, 140, 60, 0.62]],
    [150, [200, 60, 60, 0.72]],
    [250, [120, 30, 60, 0.8]],
  ],
  gusts: [
    [0, [0, 0, 0, 0]],
    [5, [150, 200, 230, 0.25]],
    [10, [220, 230, 160, 0.5]],
    [15, [240, 190, 80, 0.65]],
    [22, [235, 110, 60, 0.75]],
    [30, [180, 40, 120, 0.85]],
  ],
  snow: [
    [0, [0, 0, 0, 0]],
    [0.01, [220, 235, 255, 0.35]],
    [0.2, [180, 210, 250, 0.6]],
    [0.6, [140, 170, 240, 0.72]],
    [1.5, [190, 140, 240, 0.8]],
  ],
};

// Colorblind-safe versions. They avoid relying on red against green and change
// steadily in lightness, so each step still reads with red-green colorblindness.
// Temperature runs blue → pale → orange → deep red (the ColorBrewer RdYlBu idea,
// without the green); rain darkens from light to deep blue-violet; smoke darkens
// from pale tan to deep plum. Scales not listed here are already safe.
const SAFE = {
  temperature: [
    [-25, [49, 54, 149, 0.75]],
    [-10, [69, 117, 180, 0.7]],
    [0, [116, 173, 209, 0.65]],
    [10, [224, 243, 248, 0.6]],
    [20, [254, 224, 144, 0.62]],
    [30, [244, 109, 67, 0.68]],
    [40, [165, 0, 38, 0.75]],
  ],
  precipitation: [
    [0, [0, 0, 0, 0]],
    [0.1, [198, 219, 239, 0.45]],
    [1, [107, 174, 214, 0.65]],
    [4, [33, 113, 181, 0.75]],
    [10, [84, 39, 143, 0.85]],
  ],
  smoke: [
    [0, [0, 0, 0, 0]],
    [12, [236, 231, 205, 0.25]],
    [35, [214, 184, 125, 0.5]],
    [55, [170, 122, 78, 0.62]],
    [150, [110, 70, 120, 0.72]],
    [250, [60, 30, 80, 0.8]],
  ],
};

// The palette the whole map is using. MapsSection sets it from the
// "Colorblind-safe colors" toggle, so every caller of colorAt and legendStops
// (GridLayer, the legends) follows it without passing anything new.
let palette = 'standard';

export function setPalette(name) {
  palette = name === 'safe' ? 'safe' : 'standard';
}

export const getPalette = () => palette;

function stopsOf(scaleName) {
  return (palette === 'safe' && SAFE[scaleName]) || SCALES[scaleName];
}

export function colorAt(scaleName, value) {
  const stops = stopsOf(scaleName);
  if (value === null || Number.isNaN(value)) return null;
  if (value <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const [v1, c1] = stops[i];
    if (value <= v1) {
      const [v0, c0] = stops[i - 1];
      const t = (value - v0) / (v1 - v0);
      return c0.map((c, k) => c + (c1[k] - c) * t);
    }
  }
  return stops[stops.length - 1][1];
}

export function legendStops(scaleName) {
  return stopsOf(scaleName).map(([value, [r, g, b, a]]) => ({
    value,
    css: `rgba(${r}, ${g}, ${b}, ${Math.max(a, 0.35)})`,
  }));
}
