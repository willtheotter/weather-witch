import { DROUGHT_LEVELS } from '../../api/drought.js';
import HoverTip from './HoverTip.jsx';
import { useSourceLayers } from './hooks.js';

export const USDM_CREDIT =
  'Drought: <a href="https://droughtmonitor.unl.edu/" target="_blank" rel="noopener">U.S. Drought Monitor</a>, map courtesy of NDMC';

const colorByLevel = ['match', ['to-number', ['get', 'DM']], ...DROUGHT_LEVELS.flatMap((l) => [l.dm, l.color]), '#888888'];

/** The weekly U.S. Drought Monitor map, D0 to D4. */
export default function DroughtLayer({ data, opacity = 0.55 }) {
  useSourceLayers(
    'drought',
    data ? { type: 'geojson', data, attribution: USDM_CREDIT } : null,
    [
      { id: 'drought-fill', type: 'fill', paint: { 'fill-color': colorByLevel, 'fill-opacity': opacity } },
      { id: 'drought-edge', type: 'line', paint: { 'line-color': colorByLevel, 'line-width': 0.6, 'line-opacity': 0.8 } },
    ],
    'polygon'
  );
  return (
    <HoverTip
      layers={['drought-fill']}
      text={(f) => {
        const level = DROUGHT_LEVELS.find((l) => l.dm === Number(f.properties.DM));
        return level ? `D${level.dm}: ${level.label}` : null;
      }}
    />
  );
}
