import { useEffect, useRef } from 'react';
import { getGfsWind } from '../../data/providers/gfs';
import { sampleField } from '../../data/providers/grib2';
import { prefersReducedMotion, useGLMap } from './GLMap.jsx';
import { useSourceLayers } from './hooks.js';
import { useRefreshKey } from '../refresh.js';

export const GFS_CREDIT = 'Wind: <a href="https://www.ncei.noaa.gov/products/weather-climate-models/global-forecast" target="_blank" rel="noopener">NOAA GFS</a> via AWS Open Data';

// Bands in m/s; the panel converts them for the legend.
export const WIND_BANDS = [
  { max: 3, color: 'rgba(158, 183, 217, 0.85)' },
  { max: 7, color: 'rgba(214, 230, 242, 0.9)' },
  { max: 12, color: 'rgba(240, 210, 122, 0.9)' },
  { max: 18, color: 'rgba(240, 161, 75, 0.95)' },
  { max: Infinity, color: 'rgba(199, 173, 245, 0.95)' }, // strongest in the theme's purple, not red
];
const bandIndex = (speed) => WIND_BANDS.findIndex((b) => speed < b.max);

const SPEED = 0.22; // pixels per frame per m/s (visual only)
const MAX_AGE = 90;
const EMPTY = { type: 'FeatureCollection', features: [] };

/**
 * Wind as drifting particles over the map, from NOAA GFS (global, 1°).
 * onStatus({ loading, error, valid }) reports the field's valid time.
 */
export default function WindLayer({ onStatus, opacity = 1 }) {
  const { map } = useGLMap();
  const canvasRef = useRef(null);
  const status = useRef(onStatus);
  status.current = onStatus;

  // The credit rides on an empty source so the attribution lists it.
  useSourceLayers('wind-credit', { type: 'geojson', data: EMPTY, attribution: GFS_CREDIT }, [{ id: 'wind-credit', type: 'circle' }], 'marker');

  const refreshKey = useRefreshKey();
  useEffect(() => {
    if (!map) return undefined;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const still = prefersReducedMotion();
    let field = null;
    let particles = [];
    let raf = 0;
    let frames = 0;
    let moving = false;
    let live = true;

    const size = () => {
      const c = map.getCanvas();
      return { w: c.clientWidth, h: c.clientHeight };
    };
    const spawn = (w, h) => ({ x: Math.random() * w, y: Math.random() * h, age: Math.floor(Math.random() * MAX_AGE) });
    const reset = () => {
      const { w, h } = size();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      particles = Array.from({ length: Math.round(Math.min(3000, (w * h) / 220)) }, () => spawn(w, h));
      frames = 0;
    };
    const wind = (x, y) => {
      const ll = map.unproject([x, y]);
      const u = sampleField(field.u, ll.lat, ll.lng);
      const v = sampleField(field.v, ll.lat, ll.lng);
      return Number.isFinite(u) && Number.isFinite(v) ? [u, v] : null;
    };

    const draw = () => {
      raf = 0;
      if (!live || moving || !field) return;
      const { w, h } = size();
      if (!still) {
        // Fade the last frame so particles leave short trails.
        ctx.globalCompositeOperation = 'destination-in';
        ctx.fillStyle = 'rgba(0, 0, 0, 0.92)';
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'source-over';
      }
      // One path per color band: five strokes a frame, not one per particle.
      const paths = WIND_BANDS.map(() => new Path2D());
      for (const p of particles) {
        const uv = p.age < MAX_AGE ? wind(p.x, p.y) : null;
        if (!uv) {
          Object.assign(p, spawn(w, h), { age: 0 });
          continue;
        }
        const nx = p.x + uv[0] * SPEED;
        const ny = p.y - uv[1] * SPEED;
        const path = paths[bandIndex(Math.hypot(uv[0], uv[1]))];
        path.moveTo(p.x, p.y);
        path.lineTo(nx, ny);
        Object.assign(p, { x: nx, y: ny, age: p.age + 1 });
        if (nx < 0 || ny < 0 || nx > w || ny > h) Object.assign(p, spawn(w, h), { age: 0 });
      }
      ctx.lineWidth = 1.2;
      paths.forEach((path, i) => {
        ctx.strokeStyle = WIND_BANDS[i].color;
        ctx.stroke(path);
      });
      frames += 1;
      // With reduced motion: a short burst of streaks, then hold still.
      if (still && frames >= 40) return;
      raf = requestAnimationFrame(draw);
    };
    const start = () => {
      if (!raf) raf = requestAnimationFrame(draw);
    };

    const onMoveStart = () => {
      moving = true;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
    const onMoveEnd = () => {
      moving = false;
      reset();
      start();
    };
    map.on('movestart', onMoveStart);
    map.on('moveend', onMoveEnd);
    map.on('resize', onMoveEnd);

    reset();
    status.current?.({ loading: true });
    getGfsWind().then(
      (f) => {
        if (!live) return;
        field = f;
        status.current?.({ loading: false, valid: f.valid, run: f.run });
        start();
      },
      (error) => live && status.current?.({ loading: false, error })
    );

    return () => {
      live = false;
      cancelAnimationFrame(raf);
      map.off('movestart', onMoveStart);
      map.off('moveend', onMoveEnd);
      map.off('resize', onMoveEnd);
    };
  }, [map, refreshKey]);

  return <canvas ref={canvasRef} className="wind-particles" style={{ opacity }} aria-hidden="true" />;
}
