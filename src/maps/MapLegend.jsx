import { useState } from 'react';
import { WIND_BANDS } from './gl/WindLayer.jsx';
import { RADAR_LEGEND } from './gl/RadarLayer.jsx';
import { layerLabel } from './layers.js';
import { CENTER_TYPES, FRONT_TYPES } from './frontTypes.js';
import { isOutlookLayer, outlookRows } from './outlookStyles.js';
import { REPORT_KINDS } from './obsStyles.js';
import { DROUGHT_LEVELS } from '../api/drought.js';
import { SNOW_LEVELS, SNOW_OFF_SEASON, STORAGE_LEVELS } from '../api/water.js';
import { AQI_LEVELS } from '../api/air.js';
import { QUAKE_AGES } from '../api/quakes.js';
import { legendRows as sampledRows } from '../api/sampled.js';
import { UNIT_SYSTEMS } from '../config.js';
import { legendStops } from '../lib/colorScales.js';
import { cToUser, metersToUserSnow, msToUser } from '../lib/units.js';
import { round } from '../utils/format.js';

function rowsFor(layer, { units, imperial, oceanVar, statuses, palette }) {
  const unit = UNIT_SYSTEMS[units];
  const scale = (name, format) => legendStops(name).map((s) => ({ color: s.css, label: format(s.value) }));
  if (isOutlookLayer(layer)) return outlookRows(layer).map((r) => ({ color: r.color, label: r.label }));
  switch (layer) {
    case 'rain':
      return RADAR_LEGEND;
    case 'temperature':
      return scale('temperature', (v) => `${round(cToUser(v, units))}°`);
    case 'smoke':
      return scale('smoke', (v) => `${v} µg/m³`);
    case 'snow':
      return scale('snow', (v) => `${round(metersToUserSnow(v, units), 1)} ${unit.snow}`);
    case 'wind': {
      let lower = 0;
      return WIND_BANDS.map((b) => {
        const label = b.max === Infinity ? `${round(msToUser(lower, units))}+ ${unit.wind}` : `${round(msToUser(lower, units))}–${round(msToUser(b.max, units))}`;
        lower = b.max;
        return { color: b.color, label };
      });
    }
    case 'fireDanger':
      return sampledRows('fireDanger', imperial, palette);
    case 'ocean':
      return sampledRows(oceanVar, imperial, palette);
    case 'drought':
      return DROUGHT_LEVELS.map((l) => ({ color: l.color, label: l.label }));
    case 'water':
      return STORAGE_LEVELS.map((l) => ({ color: l.color, label: l.label, ring: true }));
    case 'snowpack':
      return [...SNOW_LEVELS, { ...SNOW_OFF_SEASON, label: 'Too early to compare' }].map((l) => ({ color: l.color, label: l.label, round: true }));
    case 'air':
      return AQI_LEVELS.map((l) => ({ color: l.color, label: l.label, round: true }));
    case 'quakes':
      return QUAKE_AGES.map((a) => ({ color: a.color, label: a.label, round: true }));
    case 'alerts':
      return (statuses.alerts?.types ?? []).slice(0, 6).map((t) => ({ color: t.color, label: t.type }));
    case 'tides':
      return [
        { color: '#2fc6c0', label: 'Tide station', round: true },
        { color: '#2fc6c0', label: 'Predicted from a nearby station', round: true, small: true },
      ];
    case 'reports':
      return Object.values(REPORT_KINDS).map((k) => ({ letter: k.letter, color: k.color, label: k.label, dot: true }));
    case 'fronts':
      return [
        ...Object.entries(FRONT_TYPES).map(([type, t]) => ({ front: type, label: t.label })),
        { letter: 'H', color: CENTER_TYPES.high.color, label: 'High pressure' },
        { letter: 'L', color: CENTER_TYPES.low.color, label: 'Low pressure' },
        { note: 'Red and blue here are the standard front colors, not warnings.' },
      ];
    case 'fires':
      return [
        { color: '#ff6a3d', label: 'Fire perimeter' },
        { color: '#ff6a3d', label: 'Reported fire', round: true },
      ];
    default:
      return null;
  }
}

/** Compact, collapsible keys in the corner of the map, one per layer that has one. */
export default function MapLegend({ layers, ...props }) {
  const keyed = layers.filter((id) => rowsFor(id, props)?.length);
  if (!keyed.length) return null;
  return (
    <div className="map-legends">
      {keyed.map((id) => (
        <LayerKey key={id} layer={id} rows={rowsFor(id, props)} startOpen={keyed.length < 2} />
      ))}
    </div>
  );
}

function LayerKey({ layer, rows, startOpen }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <div className={`map-legend${open ? '' : ' is-closed'}`}>
      <button type="button" className="map-legend-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {layerLabel(layer)} <span aria-hidden="true">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <ul>
          {rows.map((r) =>
            r.note ? (
              <li key={r.note} className="map-legend-note">
                {r.note}
              </li>
            ) : (
              <li key={r.label}>
                {r.front ? (
                  <FrontSwatch type={r.front} />
                ) : r.dot ? (
                  <span className="key-dot" style={{ background: r.color }} aria-hidden="true">
                    {r.letter}
                  </span>
                ) : r.letter ? (
                  <span className="key-letter" style={{ color: r.color }} aria-hidden="true">
                    {r.letter}
                  </span>
                ) : (
                  <span
                    className={r.ring ? 'key-ring' : 'key-swatch'}
                    style={r.ring ? { '--ring': r.color } : { background: r.color, borderRadius: r.round ? '50%' : undefined, transform: r.small ? 'scale(0.65)' : undefined }}
                  />
                )}
                {r.label}
              </li>
            )
          )}
        </ul>
      )}
    </div>
  );
}

/** A short stretch of front in its map symbols, symbols pointing up (the way it moves). */
export function FrontSwatch({ type }) {
  const t = FRONT_TYPES[type];
  const tri = (x, color) => <path d={`M${x} 9 L${x + 8} 9 L${x + 4} 3 Z`} fill={color} />;
  const half = (x, color, down = false) => <path d={down ? `M${x} 9 A4 4 0 0 0 ${x + 8} 9 Z` : `M${x} 9 A4 4 0 0 1 ${x + 8} 9 Z`} fill={color} />;
  return (
    <svg className="key-front" width="30" height="14" viewBox="0 0 30 14" aria-hidden="true">
      {type === 'stationary' ? (
        <>
          <path d="M1 9 H15" stroke={t.color} strokeWidth="2.5" />
          <path d="M15 9 H29" stroke={t.color2} strokeWidth="2.5" />
          {tri(17, t.color2)}
          {half(4, t.color, true)}
        </>
      ) : (
        <path d="M1 9 H29" stroke={t.color} strokeWidth="2.5" strokeDasharray={type === 'trough' ? '4 3' : undefined} />
      )}
      {type === 'cold' && (
        <>
          {tri(3, t.color)}
          {tri(18, t.color)}
        </>
      )}
      {type === 'warm' && (
        <>
          {half(3, t.color)}
          {half(18, t.color)}
        </>
      )}
      {type === 'occluded' && (
        <>
          {tri(3, t.color)}
          {half(18, t.color)}
        </>
      )}
    </svg>
  );
}
