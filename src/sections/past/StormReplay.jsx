// Storm replay (Past → Replay): a notable Los Angeles–area event played back
// hour by hour. The map shows archived radar, the surface fronts in effect and
// satellite fire detections; the charts below follow the same hour.
import { useEffect, useMemo, useRef, useState } from 'react';
import Chart from '../../components/charts/Chart.jsx';
import MiniMap, { Dots } from '../../maps/gl/MiniMap.jsx';
import FrontsLayer from '../../maps/gl/FrontsLayer.jsx';
import { useSourceLayers } from '../../maps/gl/hooks.js';
import { api } from '../../data/providers/backend';
import { om, OM_URL } from '../../data/providers/openMeteo';
import { parseCodedSurface } from '../../data/providers/fronts';
import { friendlyError } from '../../api/errors.js';
import { UNIT_SYSTEMS } from '../../config.js';
import { cToUser, mmToUser, msToUser, precipDigits } from '../../lib/units.js';
import { prefersReducedMotion } from '../../lib/motion.js';
import { REPLAY_CREDITS, REPLAY_EVENTS, analysisTime, firesBy, radarTiles, replayFrames } from '../../data/replayEvents.js';

const RADAR_CREDIT = 'Radar: NOAA NEXRAD via <a href="https://mesonet.agron.iastate.edu/" target="_blank" rel="noopener">Iowa Environmental Mesonet</a>';
const FIRE_CREDIT = 'Fire detections: <a href="https://firms.modaps.eosdis.nasa.gov/" target="_blank" rel="noopener">NASA FIRMS</a>';
const MONTH = 30 * 24 * 3600 * 1000;
// Numbers, not display strings: the chart plots these.
const round = (v, digits = 0) => Math.round(v * 10 ** digits) / 10 ** digits;

const CHARTS = {
  precipitation: { label: 'Rain', type: 'bars', color: '#7aa7ff', unit: (u) => `${UNIT_SYSTEMS[u].precip}/h`, conv: (v, u) => round(mmToUser(v, u), precipDigits(u)) },
  wind_gusts_10m: { label: 'Wind gusts', type: 'line', color: '#f2b880', unit: (u) => UNIT_SYSTEMS[u].wind, conv: (v, u) => round(msToUser(v, u)) },
  relative_humidity_2m: { label: 'Humidity', type: 'line', color: '#8fd3c1', unit: () => '%', conv: (v) => round(v) },
  temperature_2m: { label: 'Temperature', type: 'line', color: '#f28b82', unit: () => '°', conv: (v, u) => round(cToUser(v, u)) },
};

const clock = (ms) =>
  new Date(ms).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric' });

function RadarFrame({ time }) {
  useSourceLayers(
    'replay-radar',
    { type: 'raster', tiles: [radarTiles(time)], tileSize: 256, attribution: RADAR_CREDIT },
    [{ id: 'replay-radar-layer', type: 'raster', paint: { 'raster-opacity': 0.8, 'raster-fade-duration': 0 } }]
  );
  return null;
}

const fireStyle = (d) => ({ color: '#ff7a45', r: Math.min(9, 3 + (d.frp ?? 10) / 25), stroke: 'rgba(60,0,0,0.6)', tip: `Fire detected ${d.date} ${d.time} UTC` });

/** The hourly archive at the event's place, for its window (one request per event). */
function useArchive(event) {
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    let live = true;
    const first = event.start.slice(0, 10);
    const last = new Date(Date.parse(event.start) + event.hours * 3600_000).toISOString().slice(0, 10);
    setState({ loading: true });
    om.archive
      .get(OM_URL.archive, {
        latitude: event.place.latitude.toFixed(2),
        longitude: event.place.longitude.toFixed(2),
        start_date: first,
        end_date: last,
        hourly: ['precipitation', 'wind_gusts_10m', 'relative_humidity_2m', 'temperature_2m'],
        timezone: 'GMT',
        timeformat: 'unixtime',
        wind_speed_unit: 'ms',
      })
      .then(
        (data) => live && setState({ data }),
        (error) => live && setState({ error })
      );
    return () => {
      live = false;
    };
  }, [event]);
  return state;
}

/** Surface analyses for the event, fetched as the replay reaches them. */
function useFronts(event, time) {
  const [analyses, setAnalyses] = useState({});
  const asked = useRef(new Set());
  const want = event.layers.includes('fronts') ? analysisTime(time) : null;
  useEffect(() => {
    if (want === null || asked.current.has(want)) return;
    asked.current.add(want);
    api('/fronts/archive', { time: new Date(want).toISOString().slice(0, 16) + 'Z' }, { ttl: MONTH, retries: 0, optional: true })
      .then((body) => {
        if (!body?.productText) return;
        const parsed = parseCodedSurface(body.productText, want);
        setAnalyses((a) => ({ ...a, [want]: { ...parsed, step: 'now', dateOnly: false } }));
      })
      .catch(() => {});
  }, [want]);
  useEffect(() => {
    asked.current = new Set();
    setAnalyses({});
  }, [event]);
  if (want === null) return null;
  // The newest analysis we have at or before this hour.
  const have = Object.keys(analyses).map(Number).filter((t) => t <= want).sort((a, b) => b - a)[0];
  return have ? analyses[have] : null;
}

function useFires(event) {
  const [state, setState] = useState({});
  useEffect(() => {
    if (!event.fires) {
      setState({});
      return undefined;
    }
    let live = true;
    api('/fires/archive', event.fires, { ttl: MONTH, retries: 0, optional: true }).then(
      (body) => live && setState({ detections: body?.detections ?? [] }),
      (error) => live && setState({ error })
    );
    return () => {
      live = false;
    };
  }, [event]);
  return state;
}

export default function StormReplay({ units, theme }) {
  const [eventId, setEventId] = useState(REPLAY_EVENTS[0].id);
  const event = REPLAY_EVENTS.find((e) => e.id === eventId);
  const frames = useMemo(() => replayFrames(event), [event]);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const time = frames[Math.min(frame, frames.length - 1)];

  const archive = useArchive(event);
  const fronts = useFronts(event, time);
  const fires = useFires(event);
  const seenFires = useMemo(() => firesBy(fires.detections, time), [fires.detections, time]);

  useEffect(() => {
    setFrame(0);
    setPlaying(false);
  }, [eventId]);
  useEffect(() => {
    if (!playing) return undefined;
    // Reduced motion: a slower step, and no automatic looping.
    const slow = prefersReducedMotion();
    const id = setInterval(() => {
      setFrame((f) => {
        if (f + 1 < frames.length) return f + 1;
        if (slow) setPlaying(false);
        return slow ? f : 0;
      });
    }, slow ? 1500 : 450);
    return () => clearInterval(id);
  }, [playing, frames.length]);

  // Archive rows on the replay's hours, so the charts' marker follows the map.
  const rows = useMemo(() => {
    const h = archive.data?.hourly;
    if (!h?.time) return [];
    const index = new Map(h.time.map((t, i) => [t * 1000, i]));
    return frames.map((t) => {
      const i = index.get(t);
      const row = { t };
      for (const key of Object.keys(CHARTS)) row[key] = i === undefined ? null : h[key]?.[i] ?? null;
      return row;
    });
  }, [archive.data, frames]);

  return (
    <section className="storm-replay" aria-labelledby="replay-title">
      <h2 id="replay-title">Storm replay</h2>
      <div className="segmented" role="group" aria-label="Event to replay">
        {REPLAY_EVENTS.map((e) => (
          <button key={e.id} type="button" aria-pressed={e.id === eventId} onClick={() => setEventId(e.id)}>
            {e.short}
          </button>
        ))}
      </div>

      <h3>{event.title}</h3>
      {event.story.map((p) => (
        <p key={p.slice(0, 24)}>{p}</p>
      ))}
      <p className="aside">{event.watch}</p>

      <MiniMap key={event.id} place={event.place} center={event.center} zoom={event.zoom} minZoom={3} maxZoom={10} theme={theme} units={units} label={`Replay of ${event.title}`}>
        {event.layers.includes('radar') && <RadarFrame time={time} />}
        {fronts && <FrontsLayer step={fronts} />}
        {event.fires && <Dots id="replay-fires" items={seenFires} style={fireStyle} credit={FIRE_CREDIT} />}
      </MiniMap>

      <div className="radar-timeline">
        <button type="button" className="play" onClick={() => setPlaying((p) => !p)} aria-pressed={playing}>
          {playing ? 'Pause' : 'Play'}
        </button>
        <input
          type="range"
          min={0}
          max={frames.length - 1}
          value={frame}
          aria-label="Replay time"
          aria-valuetext={`${clock(time)} Pacific time`}
          onChange={(e) => {
            setPlaying(false);
            setFrame(Number(e.target.value));
          }}
        />
        <output>{clock(time)}</output>
      </div>
      <p className="aside" aria-live="polite">
        {event.fires && (fires.error ? 'Fire detections are unavailable here.' : `${seenFires.length} fire detection${seenFires.length === 1 ? '' : 's'} so far.`)}
        {event.layers.includes('fronts') && !fronts ? ' Loading fronts…' : ''}
      </p>

      <div className="replay-charts">
        {archive.loading && <p className="status">Loading the hourly record…</p>}
        {archive.error && <p className="status status-error">The hourly record is unavailable: {friendlyError(archive.error)}.</p>}
        {rows.length > 0 &&
          event.charts.map((key) => {
            const c = CHARTS[key];
            return (
              <figure key={key} className="replay-chart">
                <figcaption>
                  {c.label} at {event.place.name} ({c.unit(units)})
                </figcaption>
                <Chart
                  title={`${c.label} at ${event.place.name}, hour by hour during the event`}
                  rows={rows}
                  height={140}
                  x={{ key: 't', type: 'time', label: 'Time', tick: (t) => new Date(t).toLocaleDateString('en-US', { timeZone: 'America/Los_Angeles', weekday: 'short' }), format: (r) => clock(r.t) }}
                  y={{ unit: c.unit(units), min: 0 }}
                  series={[{ value: (r) => (r[key] === null ? null : c.conv(r[key], units)), label: c.label, type: c.type, color: c.color, width: 2 }]}
                  highlight={frame}
                  onSelect={(i) => {
                    setPlaying(false);
                    setFrame(i);
                  }}
                />
              </figure>
            );
          })}
      </div>

      <h3 className="visually-hidden">Sources</h3>
      <ul className="replay-credits">
        {REPLAY_CREDITS.map((c) => (
          <li key={c.label}>
            <strong>{c.label}:</strong>{' '}
            <a href={c.url} target="_blank" rel="noopener">
              {c.text}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
