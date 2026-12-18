// NOAA tide stations in view; tap one for its next high and low tides.
// The station list is fetched once a month and kept; predictions are
// fetched only for the station tapped.
import { useEffect, useMemo, useRef } from 'react';
import { getNextTides, getTideStationsInView } from '../../api/tides.js';
import { useLayerClick, useSourceLayers, useViewLoad } from './hooks.js';
import { useInfoPopup } from './infoPopup.js';

export const TIDES_CREDIT = 'Tides: <a href="https://tidesandcurrents.noaa.gov/" target="_blank" rel="noopener">NOAA CO-OPS</a>';
export const TIDES_MIN_ZOOM = 5;
const TEAL = '#2fc6c0';

/** "SAN FRANCISCO (Golden Gate)" → "San Francisco (Golden Gate)". */
export const tidyName = (name) => String(name ?? '').replace(/\b[A-Z][A-Z'.]+\b/g, (w) => (w.length <= 2 && w !== 'OF' ? w : w[0] + w.slice(1).toLowerCase()));

const when = (ms) => new Date(ms).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });

/** Popup lines for the next tides. */
export function tideLines({ last, next }, units) {
  const unit = units === 'metric' ? 'm' : 'ft';
  const line = (t) => `${t.high ? 'High' : 'Low'} ${when(t.time)}: ${t.height.toFixed(1)} ${unit}`;
  if (!next.length) return ['No predictions ahead.'];
  const rising = last ? !last.high : next[0].high;
  return [`Tide ${rising ? 'rising' : 'falling'} now.`, ...next.slice(0, 3).map(line)];
}

export default function TidesLayer({ view, units, onStatus }) {
  const { data, loading, error, needsZoom } = useViewLoad(getTideStationsInView, view, { minZoom: TIDES_MIN_ZOOM });
  const stations = useMemo(() => data ?? [], [data]);
  const geo = useMemo(
    () => ({
      type: 'FeatureCollection',
      features: stations.map((s, i) => ({ type: 'Feature', id: i, geometry: { type: 'Point', coordinates: [s.lon, s.lat] }, properties: { i, reference: s.reference } })),
    }),
    [stations]
  );
  useEffect(() => onStatus?.({ loading, error, needsZoom, count: stations.length }), [onStatus, loading, error, needsZoom, stations]);
  useSourceLayers('tides', { type: 'geojson', data: geo, attribution: TIDES_CREDIT }, LAYERS, 'marker');

  const show = useInfoPopup({ resetOn: data });
  const asked = useRef(null);
  useLayerClick('tides-dot', (f, e) => {
    const s = stations[f.properties.i];
    if (!s) return;
    const title = `${tidyName(s.name)}${s.state ? `, ${s.state}` : ''}`;
    const explainer = s.reference ? 'NOAA tide station.' : 'NOAA tide station (predicted from a nearby reference station).';
    const link = { text: 'Full tide table at NOAA', href: `https://tidesandcurrents.noaa.gov/noaatidepredictions.html?id=${s.id}` };
    asked.current = s.id;
    show(e.lngLat, { title, explainer, lines: ['Loading the tides…'], link });
    getNextTides(s.id, units)
      .then((tides) => asked.current === s.id && show(e.lngLat, { title, explainer, lines: tideLines(tides, units), extra: 'Times in your time zone; heights above mean lower low water. Predicted from the tide cycle alone: wind and storms can raise or lower the water.', link }))
      .catch(() => asked.current === s.id && show(e.lngLat, { title, explainer, lines: ['NOAA’s tide service didn’t answer. Try again in a few minutes, or open the full table.'], link }));
  });
  return null;
}

const LAYERS = [
  {
    id: 'tides-dot',
    type: 'circle',
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, ['case', ['get', 'reference'], 4, 2.5], 10, ['case', ['get', 'reference'], 7, 5]],
      'circle-color': TEAL,
      'circle-stroke-color': '#0b0a18',
      'circle-stroke-width': 1.2,
    },
  },
];
