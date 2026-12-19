// What each front and pressure center looks like and means, shared by the
// map, its legend, popups and the panel.
//
// These colors follow the standard weather-map convention (cold blue, warm
// red, occluded purple), a deliberate exception to "red only for hazards".
// The legend says so, and every type also differs by its symbols.

/** The Learn lesson on fronts (src/data/curriculum.js). */
export const FRONTS_LESSON = 'fronts-and-air-masses';

export const FRONT_TYPES = {
  cold: {
    label: 'Cold front',
    color: '#4da3ff',
    symbols: 'blue line, triangles',
    explainer: 'Colder, drier air is pushing in; expect a wind shift, a temperature drop and sometimes a quick burst of showers or storms.',
  },
  warm: {
    label: 'Warm front',
    color: '#ff5a5a',
    symbols: 'red line, semicircles',
    explainer: 'Warmer, moister air is sliding in; expect thickening clouds and steady light rain, then milder, more humid air.',
  },
  stationary: {
    label: 'Stationary front',
    color: '#ff5a5a',
    color2: '#4da3ff',
    symbols: 'red and blue line, symbols on both sides',
    explainer: 'Neither air mass is winning, so the boundary has stalled; clouds and rain can linger along it for days.',
  },
  occluded: {
    label: 'Occluded front',
    color: '#c77dff',
    symbols: 'purple line, triangles and semicircles',
    explainer: 'A cold front has caught up with a warm front; the storm is mature, often with widespread rain or snow and gusty wind.',
  },
  trough: {
    label: 'Trough',
    color: '#d9a15c',
    symbols: 'dashed line',
    explainer: 'A line of lower pressure without a sharp change in air mass; winds shift and showers can form along it.',
  },
};

export const CENTER_TYPES = {
  high: { label: 'High pressure', letter: 'H', color: '#6db3ff', explainer: 'Sinking air: usually fair, calmer and drier weather.' },
  low: { label: 'Low pressure', letter: 'L', color: '#ff6b6b', explainer: 'Rising air: clouds and rain or snow are likely, and the wind picks up nearby.' },
};

export const FRONTS_CREDIT = 'Fronts: <a href="https://www.wpc.ncep.noaa.gov/" target="_blank" rel="noopener">NOAA Weather Prediction Center</a>';

/** "Surface analysis, Fri 6:00 AM" / "Day 2 forecast, Sat Dec 19". */
export function stepLabel(step) {
  if (!step) return '';
  if (step.step === 'now') return `Surface analysis, ${new Date(step.valid).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}`;
  return `Day ${step.step} forecast, ${new Date(step.from ?? step.valid).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })}`;
}
