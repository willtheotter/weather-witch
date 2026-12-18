// What's been measured: station observations (temperature at each airport,
// buoy or ship, sized to the zoom) and the last day's storm reports.
import { useEffect, useMemo } from 'react';
import { getStationsInView, getStormReports } from '../../data/providers/observations';
import { UNIT_SYSTEMS } from '../../config.js';
import { colorAt } from '../../lib/colorScales.js';
import { cToUser, msToUser } from '../../lib/units.js';
import { compass } from '../../utils/format.js';
import { OBS_CREDIT, REPORTS_CREDIT, REPORT_KINDS, ago } from '../obsStyles.js';
import { useLayerClick, useSourceLayers, useViewLoad } from './hooks.js';
import { useInfoPopup } from './infoPopup.js';
import { useSteps } from './useSteps.js';

const css = (rgb) => (rgb ? `rgb(${rgb.map(Math.round).join(',')})` : '#b9b3c9');
const round = (n) => Math.round(n);

/** The popup lines for a station, in the reader's units. */
function stationLines(s, units) {
  const u = UNIT_SYSTEMS[units];
  const lines = [];
  if (s.temperature !== null) lines.push(`Temperature ${round(cToUser(s.temperature, units))}${u.temp}${s.dewpoint !== null ? `, dew point ${round(cToUser(s.dewpoint, units))}${u.temp}` : ''}`);
  if (s.windSpeed !== null) lines.push(s.windSpeed === 0 ? 'Wind calm' : `Wind ${s.windDirection !== null ? `${compass(s.windDirection)} ` : ''}${round(msToUser(s.windSpeed, units))} ${u.wind}${s.windGust ? `, gusts ${round(msToUser(s.windGust, units))}` : ''}`);
  if (s.pressure !== null) lines.push(`Pressure ${s.pressure.toFixed(1)} hPa`);
  if (s.seaTemperature !== null) lines.push(`Sea temperature ${round(cToUser(s.seaTemperature, units))}${u.temp}`);
  if (s.waveHeight !== null) lines.push(`Waves ${units === 'imperial' ? `${(s.waveHeight * 3.28084).toFixed(1)} ft` : `${s.waveHeight.toFixed(1)} m`}`);
  return lines;
}

/** Latest station observations in view; labels show temperature (sea temperature at buoys). */
export function StationsLayer({ view, units, onStatus }) {
  const { data, loading, error, needsZoom } = useViewLoad(getStationsInView, view, { minZoom: 3 });
  const stations = useMemo(() => data ?? [], [data]);
  const geo = useMemo(
    () => ({
      type: 'FeatureCollection',
      features: stations.flatMap((s, i) => {
        const t = s.temperature ?? s.seaTemperature;
        if (t === null) return [];
        return [{ type: 'Feature', id: i, geometry: { type: 'Point', coordinates: [s.lon, s.lat] }, properties: { i, label: `${round(cToUser(t, units))}°`, color: css(colorAt('temperature', t)), marine: s.kind === 'marine' } }];
      }),
    }),
    [stations, units]
  );
  useEffect(() => onStatus?.({ loading, error, needsZoom, count: geo.features.length }), [onStatus, loading, error, needsZoom, geo]);

  useSourceLayers('stations', { type: 'geojson', data: geo, attribution: OBS_CREDIT }, LAYERS_STATIONS, 'marker');
  const show = useInfoPopup({ resetOn: data });
  useLayerClick('stations-dot', (f, e) => {
    const s = stations[f.properties.i];
    if (!s) return;
    show(e.lngLat, {
      title: `${s.name ? `${s.name} (${s.id})` : s.id}`,
      explainer: s.kind === 'marine' ? 'Buoy or ship observation.' : 'Weather station observation.',
      lines: stationLines(s, units),
      extra: s.time ? `Observed ${ago(s.time)}` : null,
    });
  });
  return null;
}

const LAYERS_STATIONS = [
  { id: 'stations-dot', type: 'circle', paint: { 'circle-radius': 4, 'circle-color': ['get', 'color'], 'circle-stroke-color': ['case', ['get', 'marine'], '#9fd0ff', '#0b0a18'], 'circle-stroke-width': ['case', ['get', 'marine'], 1.5, 1] } },
  {
    id: 'stations-label',
    type: 'symbol',
    layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-offset': [0, -1.1], 'text-padding': 1 },
    paint: { 'text-color': '#f4efe6', 'text-halo-color': 'rgba(10, 12, 40, 0.9)', 'text-halo-width': 1.5 },
  },
];

/** Storm reports from the last 24 hours, as lettered dots; loaded while `enabled`. */
export function useStormReports(enabled) {
  return useSteps(getStormReports, enabled);
}

const kindColor = ['match', ['get', 'kind'], ...Object.entries(REPORT_KINDS).flatMap(([k, v]) => [k, v.color]), '#b9b3c9'];
const LAYERS_REPORTS = [
  { id: 'reports-dot', type: 'circle', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 5, 8, 8], 'circle-color': kindColor, 'circle-stroke-color': '#0b0a18', 'circle-stroke-width': 1.2 } },
  {
    id: 'reports-letter',
    type: 'symbol',
    minzoom: 4,
    layout: { 'text-field': ['get', 'letter'], 'text-font': ['Noto Sans Bold'], 'text-size': 9, 'text-allow-overlap': true, 'text-ignore-placement': true },
    paint: { 'text-color': '#0b0a18' },
  },
];

const magnitudeText = (r, units) => {
  if (r.magnitude === null) return '';
  const u = (r.units ?? '').toLowerCase();
  if (u === 'mph' && units === 'metric') return ` ${round(r.magnitude * 1.609344)} km/h`;
  if (u === 'inch' && units === 'metric') return ` ${(r.magnitude * 2.54).toFixed(1)} cm`;
  return ` ${r.magnitude} ${u === 'inch' ? 'in' : u}`;
};

export function ReportsLayer({ reports, units }) {
  const geo = useMemo(
    () => ({
      type: 'FeatureCollection',
      // Oldest first, so the newest draw on top.
      features: [...(reports ?? [])].reverse().map((r, i, list) => ({
        type: 'Feature',
        id: i,
        geometry: { type: 'Point', coordinates: [r.lon, r.lat] },
        properties: { i: list.length - 1 - i, kind: r.kind, letter: REPORT_KINDS[r.kind].letter },
      })),
    }),
    [reports]
  );
  useSourceLayers('reports', { type: 'geojson', data: geo, attribution: REPORTS_CREDIT }, LAYERS_REPORTS, 'marker');
  const show = useInfoPopup({ resetOn: reports });
  useLayerClick('reports-dot', (f, e) => {
    const r = reports?.[f.properties.i];
    if (!r) return;
    show(e.lngLat, {
      title: `${r.event}${magnitudeText(r, units)}`,
      explainer: r.place,
      lines: r.remarks ? [r.remarks.length > 220 ? `${r.remarks.slice(0, 217)}…` : r.remarks] : [],
      extra: `Reported ${ago(r.time)}${r.office ? ` · NWS ${r.office}` : ''}`,
    });
  });
  return null;
}
