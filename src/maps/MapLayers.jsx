// Renders one map layer by id. Used for the main view and for the right-hand
// side of the swipe comparison, so each side gets its own context.
import { TileLayer } from 'react-leaflet';
import RadarLayer from './RadarLayer.jsx';
import WindLayer from './WindLayer.jsx';
import DroughtLayer from './DroughtLayer.jsx';
import GridLayer from './GridLayer.jsx';
import WaterLayer from './WaterLayer.jsx';
import AlertsLayer from './AlertsLayer.jsx';
import SampledGridLayer from './SampledGridLayer.jsx';
import QuakeLayer from './QuakeLayer.jsx';
import SnowLayer from './SnowLayer.jsx';
import AirLayer from './AirLayer.jsx';
import { FirePerimeters, Hotspots } from './FireLayer.jsx';
import FireIncidentsLayer from './FireIncidentsLayer.jsx';
import { getGrid } from '../api/openMeteo.js';
import { hasBackend } from '../api/backend.js';

// Stable loaders so GridLayer only refetches when the map moves.
const loadPrecipForecast = (b) => getGrid(b, { variables: ['precipitation'], hours: 12 });
const loadTemperature = (b) => getGrid(b, { variables: ['temperature_2m'], hours: 24 });
const loadSmoke = (b) => getGrid(b, { variables: ['pm2_5'], endpoint: 'airQuality', hours: 24 });
const loadSnow = (b) => getGrid(b, { variables: ['snow_depth'], hours: 24 });

const SATELLITE_TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

export const noop = () => {};
export const noStatus = () => noop;

/**
 * ctx: { radarFrames, radarIndex, forecastFrame, hourFrame, perimeters, drought,
 *        water, oceanVar, imperial, units, status(key) → setter, onSelect, selectedId }
 * Clouds aren't drawn here: they need their own blended pane.
 */
export default function LayerContent({ id, ctx }) {
  const s = ctx.status;
  switch (id) {
    case 'rain':
      return (
        <>
          {ctx.radarFrames?.length > 0 && <RadarLayer frames={ctx.radarFrames} index={ctx.radarIndex} />}
          <GridLayer
            key={`rain-${ctx.palette}`}
            load={loadPrecipForecast}
            variable="precipitation"
            scale="precipitation"
            frame={ctx.forecastFrame}
            onStatus={s('rainGrid')}
          />
        </>
      );
    case 'wind':
      return <WindLayer onStatus={s('wind')} />;
    case 'temperature':
      return <GridLayer key={`temp-${ctx.palette}`} load={loadTemperature} variable="temperature_2m" scale="temperature" frame={ctx.hourFrame} onStatus={s('temperature')} />;
    case 'smoke':
      return <GridLayer key={`smoke-${ctx.palette}`} load={loadSmoke} variable="pm2_5" scale="smoke" frame={ctx.hourFrame} onStatus={s('smoke')} />;
    case 'snow':
      return <GridLayer load={loadSnow} variable="snow_depth" scale="snow" frame={ctx.hourFrame} onStatus={s('snow')} />;
    case 'fires':
      return (
        <>
          {ctx.perimeters && <FirePerimeters data={ctx.perimeters} />}
          {hasBackend && <Hotspots onStatus={s('hotspots')} />}
          <FireIncidentsLayer units={ctx.units} onSelect={ctx.onSelect} selectedId={ctx.selectedId} onStatus={s('fireIncidents')} />
        </>
      );
    case 'drought':
      return ctx.drought ? <DroughtLayer data={ctx.drought} /> : null;
    case 'water':
      return hasBackend ? (
        <WaterLayer show={ctx.water} imperial={ctx.imperial} onStatus={s('water')} onSelect={ctx.onSelect} selectedId={ctx.selectedId} />
      ) : null;
    case 'alerts':
      return <AlertsLayer onStatus={s('alerts')} />;
    case 'fireDanger':
      return <SampledGridLayer kind="fireDanger" frame={ctx.hourFrame} palette={ctx.palette} onStatus={s('fireDanger')} />;
    case 'ocean':
      return <SampledGridLayer key={ctx.oceanVar} kind={ctx.oceanVar} frame={ctx.hourFrame} palette={ctx.palette} onStatus={s('ocean')} />;
    case 'quakes':
      return <QuakeLayer imperial={ctx.imperial} onStatus={s('quakes')} onSelect={ctx.onSelect} selectedId={ctx.selectedId} />;
    case 'snowpack':
      return hasBackend ? (
        <SnowLayer imperial={ctx.imperial} onStatus={s('snowpack')} onSelect={ctx.onSelect} selectedId={ctx.selectedId} />
      ) : null;
    case 'air':
      return hasBackend ? <AirLayer onStatus={s('air')} onSelect={ctx.onSelect} selectedId={ctx.selectedId} /> : null;
    case 'satellite':
      return <TileLayer url={SATELLITE_TILES} maxNativeZoom={18} maxZoom={19} attribution="Imagery &copy; Esri, Maxar, Earthstar Geographics" />;
    default:
      return null;
  }
}
