import { GeoJSON } from 'react-leaflet';
import { DROUGHT_LEVELS } from '../api/drought.js';

const colorFor = (dm) => DROUGHT_LEVELS.find((l) => l.dm === Number(dm))?.color ?? '#888';

export default function DroughtLayer({ data }) {
  return (
    <GeoJSON
      data={data}
      attribution='Drought: <a href="https://droughtmonitor.unl.edu/">US Drought Monitor</a> (NDMC, USDA, NOAA)'
      style={(feature) => ({
        fillColor: colorFor(feature.properties.DM),
        fillOpacity: 0.55,
        color: colorFor(feature.properties.DM),
        weight: 0.6,
      })}
    />
  );
}
