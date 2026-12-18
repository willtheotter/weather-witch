import { useState } from 'react';
import { WIND_BANDS } from './gl/WindLayer.jsx';
import { RADAR_LEGEND } from './gl/RadarLayer.jsx';
import { layerLabel } from './layers.js';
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
        <LayerKey key={id} layer={id} rows={rowsFor(id, props)} startOpen={keyed.length < 3} />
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
          {rows.map((r) => (
            <li key={r.label}>
              <span
                className={r.ring ? 'key-ring' : 'key-swatch'}
                style={r.ring ? { '--ring': r.color } : { background: r.color, borderRadius: r.round ? '50%' : undefined }}
              />
              {r.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
