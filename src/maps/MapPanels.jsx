// Legends, timelines and status text under the map, one panel per layer.
import { WIND_BANDS } from './gl/WindLayer.jsx';
import { RADAR_LEGEND } from './gl/RadarLayer.jsx';
import { AIR_MIN_ZOOM } from './gl/AirLayer.jsx';
import { FLOOD_MIN_ZOOM, RIVER_MIN_ZOOM } from './gl/PointLayers.jsx';
import { DROUGHT_LEVELS } from '../api/drought.js';
import { FLOOD_LEVELS, FLOW_CLASSES, SNOW_LEVELS, SNOW_OFF_SEASON, STORAGE_LEVELS } from '../api/water.js';
import { AQI_LEVELS } from '../api/air.js';
import { QUAKE_AGES } from '../api/quakes.js';
import { legendRows } from '../api/sampled.js';
import { hasBackend } from '../api/backend.js';
import { friendlyError } from '../api/errors.js';
import { UNIT_SYSTEMS } from '../config.js';
import { legendStops } from '../lib/colorScales.js';
import { cToUser, metersToUserSnow, msToUser } from '../lib/units.js';
import { round } from '../utils/format.js';
import { CENTER_TYPES, FRONTS_LESSON, FRONT_TYPES, stepLabel } from './frontTypes.js';
import { FrontSwatch } from './MapLegend.jsx';
import { REPORT_KINDS, ago } from './obsStyles.js';
import { OUTLOOK_LAYERS, outlookDayLabel, outlookPeriod, outlookRows } from './outlookStyles.js';

const NEEDS_BACKEND = 'needs the Weather Witch backend (see the README).';

function Legend({ rows, round: roundKeys = false }) {
  return (
    <ul className="legend">
      {rows.map((r) => (
        <li key={r.label}>
          <span className={r.ring ? 'key-ring' : 'key-swatch'} style={r.ring ? { '--ring': r.color } : { background: r.color, borderRadius: roundKeys ? '50%' : undefined }} />
          {r.label}
        </li>
      ))}
    </ul>
  );
}

function StatusLine({ status, what }) {
  if (status?.loading) return <p className="aside">Sampling {what} across this view…</p>;
  if (status?.error) return <p className="aside">The {what} layer is unavailable: {friendlyError(status.error)}.</p>;
  return <p className="aside">Pan or zoom to resample this view.</p>;
}

function ScaleLegend({ scale, format, status, what, note }) {
  return (
    <>
      <ul className="legend">
        {legendStops(scale).map((s) => (
          <li key={s.value}>
            <span className="key-swatch" style={{ background: s.css }} />
            {format(s.value)}
          </li>
        ))}
      </ul>
      {note && <p className="aside">{note}</p>}
      <StatusLine status={status} what={what} />
    </>
  );
}

/** Radar key and what the loop covers; the time slider lives on the map. */
function RainPanel({ rain }) {
  if (rain?.error) return <p className="aside">Radar is unavailable: {friendlyError(rain.error)}.</p>;
  return (
    <>
      <Legend rows={RADAR_LEGEND} />
      <p className="aside">
        {rain?.region === 'us'
          ? 'The past hour of NEXRAD radar, then the HRRR model’s next 3 hours (marked forecast on the slider). '
          : 'The past two hours of radar from RainViewer. Forecast radar covers the United States only. '}
        Radar has gaps over open ocean and far from radar sites.
      </p>
    </>
  );
}

function WindPanel({ status, units }) {
  const unit = UNIT_SYSTEMS[units].wind;
  let lower = 0;
  return (
    <>
      <ul className="legend">
        {WIND_BANDS.map((band) => {
          const label =
            band.max === Infinity
              ? `${round(msToUser(lower, units))}+ ${unit}`
              : `${round(msToUser(lower, units))}–${round(msToUser(band.max, units))} ${unit}`;
          lower = band.max;
          return (
            <li key={label}>
              <span className="key-swatch" style={{ background: band.color }} />
              {label}
            </li>
          );
        })}
      </ul>
      <p className="aside">
        {status?.loading && 'Sampling wind across this view…'}
        {status?.error && `Wind data is unavailable: ${friendlyError(status.error)}.`}
        {status?.maxSpeed !== undefined &&
          !status.loading &&
          `Strongest wind in view: ${round(msToUser(status.maxSpeed, units))} ${unit}. Pan or zoom to resample.`}
      </p>
    </>
  );
}

function FirePanel({ perimeters, hotspotStatus, incidentStatus }) {
  const count = perimeters.data?.features?.length;
  return (
    <>
      <ul className="legend">
        <li>
          <span className="key-swatch" style={{ background: '#ff6a3d' }} />
          Active fire perimeter
        </li>
        <li>
          <span className="key-swatch" style={{ background: '#ff6a3d', borderRadius: '50%', opacity: 0.7 }} />
          Reported fire, sized by acres
        </li>
        {hasBackend && (
          <li>
            <span className="key-swatch" style={{ background: '#ff8c1a', borderRadius: '50%' }} />
            Satellite heat detection, last 24 hours
          </li>
        )}
      </ul>
      <p className="aside">
        {perimeters.loading && 'Loading active fire perimeters… '}
        {perimeters.error && `Fire perimeters are unavailable: ${friendlyError(perimeters.error)}. `}
        {count !== undefined && `${count} active ${count === 1 ? 'perimeter' : 'perimeters'} in the US. `}
        {hasBackend && hotspotStatus && `${hotspotStatus.count} heat detections in view. `}
        {incidentStatus?.needsZoom && 'Zoom in to see reported fires. '}
        {!incidentStatus?.needsZoom && incidentStatus?.count !== undefined && `${incidentStatus.count} reported fires in view. `}
        Perimeters cover the United States and update through the day. Click a fire’s dot for its details and where the wind
        will push it.
      </p>
    </>
  );
}

function DroughtPanel({ drought, place }) {
  return (
    <>
      <Legend rows={DROUGHT_LEVELS.map((l) => ({ label: l.label, color: l.color }))} />
      <p className="aside">
        {drought.loading && 'Loading the latest drought map… '}
        {drought.error && `The drought map is unavailable: ${friendlyError(drought.error)}. `}
        Updated weekly on Thursdays. Covers the United States only
        {place.countryCode && place.countryCode !== 'US' ? `, so ${place.name} isn’t shaded.` : '.'}
      </p>
    </>
  );
}

function WaterPanel({ water, setWater, status, place }) {
  if (!hasBackend) return <p className="aside">Reservoir and river levels {NEEDS_BACKEND}</p>;
  const toggle = (key) => (e) => setWater((w) => ({ ...w, [key]: e.target.checked }));
  const { reservoirs: res, rivers: riv, floods: fl } = status ?? {};
  return (
    <>
      <div className="map-toggles" role="group" aria-label="Water layers">
        {[
          ['reservoirs', 'Reservoirs'],
          ['rivers', 'River gauges'],
          ['floods', 'Flood forecasts'],
          ['waterways', 'Rivers and lakes outline'],
        ].map(([key, label]) => (
          <label key={key} className="map-check">
            <input type="checkbox" checked={Boolean(water[key])} onChange={toggle(key)} />
            {label}
          </label>
        ))}
      </div>

      {water.reservoirs && (
        <>
          <Legend rows={STORAGE_LEVELS.map((l) => ({ label: l.label, color: l.color, ring: true }))} />
          <p className="aside">
            Each ring is sized by how much the reservoir can hold; the solid center shows how full it is now.
            {res?.loading && ' Loading reservoir storage…'}
            {res?.error && ` Reservoir storage is unavailable: ${friendlyError(res.error)}.`}
            {res?.count !== undefined && ` ${res.count} reservoirs reporting.`}
          </p>
        </>
      )}

      {water.rivers && (
        <>
          <Legend rows={FLOW_CLASSES.map((c) => ({ label: c.label, color: c.color }))} round />
          <p className="aside">
            River dots compare each gauge’s latest flow with its history for today’s date.
            {riv?.needsZoom && ` Zoom in to level ${RIVER_MIN_ZOOM} or closer to see river gauges.`}
            {!riv?.needsZoom && riv?.loading && ' Checking river gauges in this view…'}
            {!riv?.needsZoom && riv?.error && ` River gauges are unavailable: ${friendlyError(riv.error)}.`}
            {!riv?.needsZoom && riv?.count !== undefined && ` ${riv.count} gauges in view.`}
            {riv?.truncated && ' Showing the largest rivers; zoom in for smaller streams.'}
          </p>
        </>
      )}

      {water.floods && (
        <>
          <Legend rows={FLOOD_LEVELS.map((l) => ({ label: l.label, color: l.color, ring: true }))} />
          <p className="aside">
            Rings are NWS river forecast points, colored by the highest level forecast over the coming days. Points with
            no flooding expected are small dots.
            {fl?.needsZoom && ` Zoom in to level ${FLOOD_MIN_ZOOM} or closer to see them.`}
            {!fl?.needsZoom && fl?.loading && ' Loading river forecasts…'}
            {!fl?.needsZoom && fl?.error && ` River forecasts are unavailable: ${friendlyError(fl.error)}.`}
            {!fl?.needsZoom && fl?.count !== undefined && ` ${fl.count} forecast points in view.`}
          </p>
        </>
      )}

      <p className="aside">
        Reservoir storage comes from NRCS for the western US and California DWR for California. River flow comes from
        USGS gauges, and flood forecasts from the National Weather Service. Natural lakes appear only where they’re
        managed as reservoirs.
        {place.countryCode && place.countryCode !== 'US' ? ' Water data covers the United States only.' : ''}
      </p>
    </>
  );
}

function CloudsPanel() {
  return (
    <p className="aside">
      Live infrared satellite imagery from GOES, updated about every 5 minutes. Brighter means colder, higher cloud tops,
      so storms stand out, and it works day and night. The chart below shows the cloud forecast for the next two days.
    </p>
  );
}

function FrontsPanel({ status, step, onLearn }) {
  const steps = status?.steps ?? [];
  const now = steps.find((s) => s.step === 'now');
  return (
    <>
      <ul className="legend front-legend">
        {Object.entries(FRONT_TYPES).map(([type, t]) => (
          <li key={type}>
            <FrontSwatch type={type} />
            <span>
              <strong>{t.label}:</strong> {t.explainer}
            </span>
          </li>
        ))}
        {Object.values(CENTER_TYPES).map((c) => (
          <li key={c.letter}>
            <span className="key-letter" style={{ color: c.color }} aria-hidden="true">
              {c.letter}
            </span>
            <span>
              <strong>{c.label}:</strong> {c.explainer}
            </span>
          </li>
        ))}
      </ul>
      <p className="aside">
        {status?.loading && !steps.length && 'Loading fronts… '}
        {status?.error && !steps.length && `Fronts are unavailable: ${friendlyError(status.error)}. `}
        {step && `Showing: ${stepLabel(step)}. `}
        {steps.length > 0 && !now && 'The current analysis didn’t load, so only forecast days are shown. '}
        Use the time slider for the next three days. The latest analysis gives each high and low’s pressure in hectopascals; forecast days don’t. Red and blue are the standard front colors here, not warnings. Tap a front for what it means. From NOAA’s Weather Prediction Center, which covers North America and nearby oceans.
      </p>
      {onLearn && (
        <p className="aside">
          <button type="button" className="link-button" onClick={() => onLearn(FRONTS_LESSON)}>
            Learn how fronts work
          </button>
        </p>
      )}
    </>
  );
}

function OutlookPanel({ id, status, day }) {
  const style = OUTLOOK_LAYERS[id];
  const days = status?.steps ?? [];
  const when = (ms) => new Date(ms).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  return (
    <>
      <p className="aside">{style.about}</p>
      <ul className="legend outlook-legend">
        {outlookRows(id).map((r) => (
          <li key={r.code}>
            <span className="key-swatch" style={{ background: r.color }} />
            <span>
              <strong>{r.label}:</strong> {r.meaning}
            </span>
          </li>
        ))}
      </ul>
      <p className="aside">
        {status?.loading && !days.length && 'Loading the outlook… '}
        {status?.error && !days.length && `The outlook is unavailable: ${friendlyError(status.error)}. `}
        {day && `Showing ${outlookDayLabel(day)}, ${outlookPeriod(day)}. `}
        {day && !day.areas.length && 'No risk areas that day. '}
        {day?.issued && `Issued ${when(day.issued)}. `}
        Use the time slider for the other days. From the {style.center}; US only.{' '}
        <a href={style.link(day?.day ?? 1).href} target="_blank" rel="noopener">
          {style.link(day?.day ?? 1).text}
        </a>
      </p>
    </>
  );
}

function ReportsPanel({ status }) {
  const reports = status?.reports ?? [];
  const counts = Object.keys(REPORT_KINDS).map((k) => [k, reports.filter((r) => r.kind === k).length]).filter(([, n]) => n);
  const latest = reports[0];
  return (
    <>
      <ul className="legend">
        {counts.map(([k, n]) => (
          <li key={k}>
            <span className="key-dot" style={{ background: REPORT_KINDS[k].color }} aria-hidden="true">
              {REPORT_KINDS[k].letter}
            </span>
            {REPORT_KINDS[k].label} ({n})
          </li>
        ))}
      </ul>
      <p className="aside">
        {status?.loading && !reports.length && 'Loading storm reports… '}
        {status?.error && !reports.length && `Storm reports are unavailable: ${friendlyError(status.error)}. `}
        {!status?.loading && !status?.error && !reports.length && 'No storm reports in the last 24 hours. '}
        {latest && `${reports.length} reports in the last 24 hours; the latest ${ago(latest.time)}. `}
        What spotters, emergency managers and NWS offices measured or saw: tornadoes, hail, wind, flooding, snow and ice. Preliminary, and US only. Tap a dot for the details.
      </p>
    </>
  );
}

function TidesPanel({ status }) {
  return (
    <p className="aside">
      {status?.needsZoom && 'Zoom in to a coast to see tide stations. '}
      {status?.loading && 'Loading tide stations… '}
      {status?.error && `Tide stations are unavailable: ${friendlyError(status.error)}. `}
      {status?.count > 0 && `${status.count} tide stations in view. `}
      {status?.count === 0 && !status?.needsZoom && !status?.loading && 'No tide stations in view. '}
      NOAA’s tide stations along US coasts and islands. Larger dots have their own predictions; smaller ones are predicted from a nearby station. Tap one for the next high and low tides. US only.
    </p>
  );
}

function StationsPanel({ status }) {
  return (
    <p className="aside">
      {status?.needsZoom && 'Zoom in to see weather stations. '}
      {status?.loading && 'Loading stations in view… '}
      {status?.error && `Station observations are unavailable: ${friendlyError(status.error)}. `}
      {status?.count > 0 && `${status.count} stations in view. `}
      The latest reading at airports, buoys and ships (from the NWS and NDBC), colored by temperature. Dots ringed in light blue are buoys or ships, showing sea temperature when they don’t report the air. Zoom in for more stations; tap one for wind, pressure and waves.
    </p>
  );
}

function AlertsPanel({ status }) {
  const types = status?.types ?? [];
  return (
    <>
      {types.length > 0 && <Legend rows={types.slice(0, 14).map((t) => ({ label: `${t.type} (${t.count})`, color: t.color }))} />}
      <p className="aside">
        {status?.loading && 'Loading alerts in this view… '}
        {status?.error && `Alerts are unavailable: ${friendlyError(status.error)}. `}
        {!status?.loading && !status?.error && !types.length && 'No watches, warnings or advisories in this view. '}
        Click inside an alert to read the full National Weather Service message below. US only.
      </p>
    </>
  );
}

function SampledPanel({ kind, status, hourly, imperial, note, palette }) {
  return (
    <>
      <Legend rows={legendRows(kind, imperial, palette)} />
      {note && <p className="aside">{note}</p>}
      <p className="aside">
        {status?.loading && 'Sampling the forecast across this view… '}
        {status?.error && `This layer is unavailable: ${friendlyError(status.error)}. `}
        Pan or zoom to resample. Hover a cell for its value.
      </p>
    </>
  );
}

function OceanPanel({ status, hourly, imperial, oceanVar, setOceanVar, palette }) {
  return (
    <>
      <div className="segmented" role="group" aria-label="Ocean layer">
        {[
          ['sst', 'Sea temperature'],
          ['waves', 'Wave height'],
        ].map(([id, label]) => (
          <button key={id} type="button" aria-pressed={oceanVar === id} onClick={() => setOceanVar(id)}>
            {label}
          </button>
        ))}
      </div>
      <SampledPanel
        kind={oceanVar}
        status={status}
        hourly={hourly}
        imperial={imperial}
        palette={palette}
        note="Ocean forecast from Open-Meteo’s marine models. Cells over land stay empty; the Ocean floor map style pairs well with this layer."
      />
    </>
  );
}

function QuakesPanel({ status }) {
  const big = status?.strongest;
  return (
    <>
      <Legend rows={QUAKE_AGES.map((a) => ({ label: a.label, color: a.color }))} round />
      <p className="aside">
        {status?.loading && 'Loading earthquakes… '}
        {status?.error && `Earthquakes are unavailable: ${friendlyError(status.error)}. `}
        {big && `Strongest in the past day: magnitude ${big.mag.toFixed(1)}, ${big.place}. `}
        Circle size grows with magnitude. Shows every quake from the past day and magnitude 2.5 and up for the past
        week, worldwide, from the USGS. Click a circle for felt reports and details.
      </p>
    </>
  );
}

function SnowpackPanel({ status }) {
  if (!hasBackend) return <p className="aside">Snowpack {NEEDS_BACKEND}</p>;
  return (
    <>
      <Legend rows={[...SNOW_LEVELS, SNOW_OFF_SEASON].map((l) => ({ label: l.label, color: l.color }))} round />
      <p className="aside">
        {status?.loading && 'Loading snowpack… '}
        {status?.error && `Snowpack is unavailable: ${friendlyError(status.error)}. `}
        {status?.count !== undefined && `${status.count} mountain sites reporting. `}
        Water stored in the snow at NRCS SNOTEL sites, compared with the usual amount for the date. Western US only. Click a
        site to see its whole season.
      </p>
    </>
  );
}

function AirPanel({ status }) {
  if (!hasBackend) return <p className="aside">Air monitors {NEEDS_BACKEND}</p>;
  return (
    <>
      <Legend rows={AQI_LEVELS.map((l) => ({ label: l.label, color: l.color }))} round />
      <p className="aside">
        {status?.needsZoom && `Zoom in to level ${AIR_MIN_ZOOM} or closer to see air monitors. `}
        {!status?.needsZoom && status?.loading && 'Loading air monitors… '}
        {!status?.needsZoom && status?.error && `Air monitors are unavailable: ${friendlyError(status.error)}. `}
        {!status?.needsZoom && status?.count !== undefined && `${status.count} monitors in view. `}
        Measured AQI from EPA AirNow ground monitors, the worse of PM2.5 and ozone. Compare with the modeled Smoke layer, or
        click a monitor for its past day.
      </p>
    </>
  );
}

/** The panel for whichever layer is showing. */
export default function LayerPanel(props) {
  const { layer, statuses: st, units, imperial, place, rain, hourly, perimeters, drought, water, setWater, oceanVar, setOceanVar, palette } = props;
  switch (layer) {
    case 'rain':
      return <RainPanel rain={rain} />;
    case 'wind':
      return <WindPanel status={st.wind} units={units} />;
    case 'severe':
    case 'fireOutlook':
    case 'floodOutlook':
      return <OutlookPanel id={layer} status={st[layer]} day={props.steps?.[layer]} />;
    case 'reports':
      return <ReportsPanel status={st.reports} />;
    case 'tides':
      return <TidesPanel status={st.tides} />;
    case 'stations':
      return <StationsPanel status={st.stations} />;
    case 'fronts':
      return <FrontsPanel status={st.fronts} step={props.frontStep} onLearn={props.onLearn} />;
    case 'temperature':
      return (
        <>
          <ScaleLegend scale="temperature" status={st.temperature} format={(v) => `${round(cToUser(v, units))}°`} what="temperature" />
        </>
      );
    case 'smoke':
      return (
        <>
          <ScaleLegend
            scale="smoke"
            status={st.smoke}
            format={(v) => `${v}`}
            what="smoke"
            note="Fine particles (PM2.5) in µg/m³ from a forecast model. Above 35 is unhealthy for sensitive groups."
          />
        </>
      );
    case 'snow':
      return (
        <>
          <ScaleLegend
            scale="snow"
            status={st.snow}
            format={(v) => `${round(metersToUserSnow(v, units), 1)} ${UNIT_SYSTEMS[units].snow}`}
            what="snow depth"
            note="Modeled snow on the ground. Mountain values are smoothed over the grid."
          />
        </>
      );
    case 'clouds':
      return <CloudsPanel />;
    case 'alerts':
      return <AlertsPanel status={st.alerts} />;
    case 'fires':
      return <FirePanel perimeters={perimeters} hotspotStatus={st.hotspots} incidentStatus={st.fireIncidents} />;
    case 'fireDanger':
      return (
        <SampledPanel
          kind="fireDanger"
          status={st.fireDanger}
          hourly={hourly}
          imperial={imperial}
          palette={palette}
          note="How quickly a fire could spread from forecast temperature, humidity and wind (the Fosberg index). It doesn’t account for how dry the vegetation is, so read it alongside red flag warnings in the Alerts layer."
        />
      );
    case 'air':
      return <AirPanel status={st.air} />;
    case 'water':
      return <WaterPanel water={water} setWater={setWater} status={st.water} place={place} />;
    case 'snowpack':
      return <SnowpackPanel status={st.snowpack} />;
    case 'drought':
      return <DroughtPanel drought={drought} place={place} />;
    case 'ocean':
      return <OceanPanel status={st.ocean} hourly={hourly} imperial={imperial} oceanVar={oceanVar} setOceanVar={setOceanVar} palette={palette} />;
    case 'quakes':
      return <QuakesPanel status={st.quakes} />;
    default:
      return <p className="aside">Weather layers are off. Pick a map style above, and turn on relief shading to bring out the terrain.</p>;
  }
}
