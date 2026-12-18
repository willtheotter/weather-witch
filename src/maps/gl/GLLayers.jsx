// One map layer by id, for the main map and the compare side. Each side
// passes its own context, so the compare side reports nothing and opens no cards.
import RadarLayer from './RadarLayer.jsx';
import WindLayer from './WindLayer.jsx';
import AlertLayer from './AlertLayer.jsx';
import { FirePerimeters, Hotspots } from './FireLayer.jsx';
import DroughtLayer from './DroughtLayer.jsx';
import AirLayer from './AirLayer.jsx';
import GridOverlay from './GridOverlay.jsx';
import { FireIncidents, QuakeLayer, SnowpackLayer, WaterLayer } from './PointLayers.jsx';
import { CityTemps, CloudsLayer } from './Overlays.jsx';
import FrontsLayer from './FrontsLayer.jsx';
import OutlookLayer from './OutlookLayer.jsx';
import { ReportsLayer, StationsLayer } from './ObservationLayers.jsx';
import TidesLayer from './TidesLayer.jsx';
import { basemapById } from '../basemaps.js';
import { useSourceLayers } from './hooks.js';
import { hasBackend } from '../../api/backend.js';

/** Esri imagery as a layer, for comparing a weather layer with the ground. */
function SatellitePhoto() {
  const imagery = basemapById('satellite').layers[0];
  useSourceLayers(
    'photo',
    { type: 'raster', tiles: [imagery.url], tileSize: 256, maxzoom: imagery.maxNativeZoom, attribution: imagery.attribution },
    [{ id: 'photo', type: 'raster' }],
    'weather'
  );
  return null;
}

/**
 * ctx: { view, radar, frame, grid, hour, perimeters, drought, water, units,
 *        imperial, palette, opacity, satellite, status(key), onSelect, selectedId,
 *        fronts (the FrontMap step to show), onLearn(lessonId) }
 */
export default function GLLayer({ id, ctx }) {
  const s = ctx.status;
  const pick = { onSelect: ctx.onSelect, selectedId: ctx.selectedId };
  switch (id) {
    case 'rain':
      return ctx.radar?.frames?.length ? <RadarLayer frames={ctx.radar.frames} index={ctx.frame} opacity={ctx.opacity} /> : null;
    case 'wind':
      return <WindLayer onStatus={s('wind')} opacity={ctx.opacity} />;
    case 'temperature':
    case 'smoke':
    case 'snow':
    case 'fireDanger':
    case 'ocean':
      return (
        <>
          <GridOverlay key={ctx.grid?.kind} kind={ctx.grid?.kind} grid={ctx.grid?.grid} data={ctx.grid?.data} frame={ctx.hour} palette={ctx.palette} opacity={ctx.opacity} />
          {id === 'temperature' && <CityTemps units={ctx.units} time={ctx.hourTime} />}
        </>
      );
    case 'fronts':
      return ctx.fronts ? <FrontsLayer step={ctx.fronts} onLearn={ctx.onLearn} /> : null;
    case 'severe':
    case 'fireOutlook':
    case 'floodOutlook':
      return ctx.steps?.[id] ? <OutlookLayer id={id} day={ctx.steps[id]} opacity={ctx.opacity} /> : null;
    case 'tides':
      return <TidesLayer view={ctx.view} units={ctx.units} onStatus={s('tides')} />;
    case 'stations':
      return <StationsLayer view={ctx.view} units={ctx.units} onStatus={s('stations')} />;
    case 'reports':
      return ctx.reports ? <ReportsLayer reports={ctx.reports} units={ctx.units} /> : null;
    case 'clouds':
      return <CloudsLayer satellite={ctx.satellite} opacity={ctx.opacity} />;
    case 'alerts':
      return <AlertLayer view={ctx.view} onStatus={s('alerts')} />;
    case 'fires':
      return (
        <>
          {ctx.perimeters && <FirePerimeters data={ctx.perimeters} onSelect={ctx.onSelect} />}
          {hasBackend && <Hotspots view={ctx.view} onStatus={s('hotspots')} />}
          <FireIncidents view={ctx.view} units={ctx.units} onStatus={s('fireIncidents')} {...pick} />
        </>
      );
    case 'drought':
      return ctx.drought ? <DroughtLayer data={ctx.drought} /> : null;
    case 'air':
      return hasBackend ? <AirLayer view={ctx.view} onStatus={s('air')} {...pick} /> : null;
    case 'water':
      return hasBackend ? <WaterLayer view={ctx.view} show={ctx.water} imperial={ctx.imperial} onStatus={s('water')} {...pick} /> : null;
    case 'snowpack':
      return hasBackend ? <SnowpackLayer imperial={ctx.imperial} onStatus={s('snowpack')} {...pick} /> : null;
    case 'quakes':
      return <QuakeLayer imperial={ctx.imperial} onStatus={s('quakes')} {...pick} />;
    case 'satellite':
      return <SatellitePhoto />;
    default:
      return null;
  }
}
