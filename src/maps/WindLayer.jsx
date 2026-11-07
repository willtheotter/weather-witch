import { useEffect, useRef } from 'react';
import { useMap } from 'react-leaflet';
import { getWindGrid } from '../api/openMeteo.js';

// Particle speed on screen, in pixels per frame per m/s. Visual only.
const SPEED_SCALE = 0.25;
const MAX_AGE = 90;

// Bands in m/s; MapsSection converts them for the legend.
export const WIND_BANDS = [
  { max: 3, color: 'rgba(158, 183, 217, 0.85)' },
  { max: 7, color: 'rgba(214, 230, 242, 0.9)' },
  { max: 12, color: 'rgba(240, 210, 122, 0.9)' },
  { max: 18, color: 'rgba(240, 161, 75, 0.95)' },
  { max: Infinity, color: 'rgba(232, 87, 74, 0.95)' },
];

const bandIndex = (speed) => WIND_BANDS.findIndex((b) => speed < b.max);

export default function WindLayer({ onStatus }) {
  const map = useMap();
  const gridRef = useRef(null);

  useEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.className = 'wind-canvas';
    map.getContainer().appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let particles = [];
    let raf = 0;
    let framesDrawn = 0;
    let fetchTimer = 0;
    let cancelled = false;

    const spawn = (w, h) => ({ x: Math.random() * w, y: Math.random() * h, age: Math.floor(Math.random() * MAX_AGE) });

    const seed = () => {
      const { x: w, y: h } = map.getSize();
      const count = Math.round(Math.min(2500, (w * h) / 250));
      particles = Array.from({ length: count }, () => spawn(w, h));
    };

    const resize = () => {
      const { x: w, y: h } = map.getSize();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed();
    };

    // Bilinear interpolation of u/v from the sampled grid.
    const sample = (lat, lon) => {
      const g = gridRef.current;
      if (!g) return null;
      const fi = (lat - g.south) / g.dLat;
      const fj = (lon - g.west) / g.dLon;
      if (fi < 0 || fj < 0 || fi > g.size - 1 || fj > g.size - 1) return null;
      const i0 = Math.min(Math.floor(fi), g.size - 2);
      const j0 = Math.min(Math.floor(fj), g.size - 2);
      const ti = fi - i0;
      const tj = fj - j0;
      const lerp = (arr) => {
        const a = arr[i0 * g.size + j0];
        const b = arr[i0 * g.size + j0 + 1];
        const c = arr[(i0 + 1) * g.size + j0];
        const d = arr[(i0 + 1) * g.size + j0 + 1];
        return a * (1 - ti) * (1 - tj) + b * (1 - ti) * tj + c * ti * (1 - tj) + d * ti * tj;
      };
      return [lerp(g.u), lerp(g.v)];
    };

    const draw = () => {
      const { x: w, y: h } = map.getSize();
      if (!reduceMotion) {
        // Fade the previous frame so particles leave trails.
        ctx.globalCompositeOperation = 'destination-in';
        ctx.fillStyle = 'rgba(0, 0, 0, 0.92)';
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'source-over';
      }
      if (gridRef.current) {
        // One path per color band, so each frame strokes five times
        // instead of once per particle.
        const paths = WIND_BANDS.map(() => new Path2D());
        for (const p of particles) {
          const ll = map.containerPointToLatLng([p.x, p.y]);
          const uv = sample(ll.lat, ll.lng);
          if (!uv || p.age > MAX_AGE) {
            Object.assign(p, spawn(w, h), { age: 0 });
            continue;
          }
          const nx = p.x + uv[0] * SPEED_SCALE;
          const ny = p.y - uv[1] * SPEED_SCALE;
          const path = paths[bandIndex(Math.hypot(uv[0], uv[1]))];
          path.moveTo(p.x, p.y);
          path.lineTo(nx, ny);
          p.x = nx;
          p.y = ny;
          p.age += 1;
          if (nx < 0 || ny < 0 || nx > w || ny > h) Object.assign(p, spawn(w, h), { age: 0 });
        }
        ctx.lineWidth = 1.2;
        paths.forEach((path, i) => {
          ctx.strokeStyle = WIND_BANDS[i].color;
          ctx.stroke(path);
        });
        framesDrawn += 1;
      }
      // With reduced motion, draw a short burst of streaks, then hold still.
      if (reduceMotion && framesDrawn >= 60) {
        raf = 0;
        return;
      }
      raf = requestAnimationFrame(draw);
    };

    const start = () => {
      framesDrawn = 0;
      if (!raf) raf = requestAnimationFrame(draw);
    };

    const load = async () => {
      const b = map.getBounds();
      const bounds = {
        south: Math.max(-85, b.getSouth()),
        north: Math.min(85, b.getNorth()),
        west: Math.max(-180, b.getWest()),
        east: Math.min(180, b.getEast()),
      };
      onStatus?.({ loading: true });
      try {
        const grid = await getWindGrid(bounds);
        if (cancelled) return;
        gridRef.current = grid;
        let max = 0;
        for (let k = 0; k < grid.u.length; k++) max = Math.max(max, Math.hypot(grid.u[k], grid.v[k]));
        onStatus?.({ loading: false, maxSpeed: max });
        start();
      } catch (error) {
        if (!cancelled) onStatus?.({ loading: false, error });
      }
    };

    const onMoveStart = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.style.opacity = '0';
    };
    const onMoveEnd = () => {
      canvas.style.opacity = '1';
      seed();
      start();
      clearTimeout(fetchTimer);
      fetchTimer = setTimeout(load, 500);
    };

    map.on('movestart', onMoveStart);
    map.on('moveend', onMoveEnd);
    map.on('resize', resize);
    resize();
    load();
    start();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      clearTimeout(fetchTimer);
      map.off('movestart', onMoveStart);
      map.off('moveend', onMoveEnd);
      map.off('resize', resize);
      canvas.remove();
      gridRef.current = null;
    };
  }, [map, onStatus]);

  return null;
}
