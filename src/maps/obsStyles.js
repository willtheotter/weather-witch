// Storm report kinds as drawn on the map: a colored dot with a letter, so
// the kind reads without color. Colors follow SPC's storm report maps
// (tornado red, wind blue, hail green) where it has one.
export const REPORT_KINDS = {
  tornado: { label: 'Tornado or funnel', letter: 'T', color: '#ff4040' },
  wind: { label: 'Wind gust or damage', letter: 'W', color: '#5aa9ff' },
  hail: { label: 'Hail', letter: 'H', color: '#3fc46a' },
  flood: { label: 'Flood or heavy rain', letter: 'F', color: '#2fc6c0' },
  winter: { label: 'Snow or ice', letter: 'S', color: '#d6e4ff' },
  other: { label: 'Other', letter: '•', color: '#b9b3c9' },
};

export const OBS_CREDIT = 'Observations: <a href="https://www.weather.gov/" target="_blank" rel="noopener">NOAA National Weather Service</a> and <a href="https://www.ndbc.noaa.gov/" target="_blank" rel="noopener">NDBC</a>';
export const REPORTS_CREDIT = 'Storm reports: <a href="https://www.weather.gov/" target="_blank" rel="noopener">NOAA National Weather Service</a>';

/** "12 min ago", "3 h ago". */
export function ago(ms, now = Date.now()) {
  const mins = Math.max(0, Math.round((now - ms) / 60000));
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  return `${h} h ago`;
}
