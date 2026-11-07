import { useEffect, useRef } from 'react';
import { useMap } from 'react-leaflet';
import { colorAt } from '../lib/colorScales.js';

/**
 * Smooth color overlay from values sampled on a lat/lon grid.
 *  load(bounds) -> grid from getGrid()   (must be a stable function)
 *  variable     -> which variable in grid.values to draw
 *  frame        -> hourly frame index; -1 hides the layer
 */
export default function GridLayer({ load, variable, scale, frame = 0, onStatus, cell = 6 }) {
  const map = useMap();
  const gridRef = useRef(null);
  const frameRef = useRef(frame);
  const drawRef = useRef(() => {});

  useEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.className = 'grid-canvas';
    map.getContainer().appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const off = document.createElement('canvas');
    const offCtx = off.getContext('2d');
    let timer = 0;
    let cancelled = false;

    const sample = (values, lat, lon) => {
      const g = gridRef.current;
      const fi = (lat - g.south) / g.dLat;
      const fj = (lon - g.west) / g.dLon;
      if (fi < 0 || fj < 0 || fi > g.size - 1 || fj > g.size - 1) return NaN;
      const i0 = Math.min(Math.floor(fi), g.size - 2);
      const j0 = Math.min(Math.floor(fj), g.size - 2);
      const ti = fi - i0;
      const tj = fj - j0;
      const a = values[i0 * g.size + j0];
      const b = values[i0 * g.size + j0 + 1];
      const c = values[(i0 + 1) * g.size + j0];
      const d = values[(i0 + 1) * g.size + j0 + 1];
      return a * (1 - ti) * (1 - tj) + b * (1 - ti) * tj + c * ti * (1 - tj) + d * ti * tj;
    };

    const draw = () => {
      const { x: w, y: h } = map.getSize();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const g = gridRef.current;
      const values = g?.values?.[variable]?.[frameRef.current];
      if (!values) return;
      const cols = Math.ceil(w / cell);
      const rows = Math.ceil(h / cell);
      off.width = cols;
      off.height = rows;
      const image = offCtx.createImageData(cols, rows);
      for (let r = 0; r < rows; r++) {
        for (let col = 0; col < cols; col++) {
          const ll = map.containerPointToLatLng([col * cell + cell / 2, r * cell + cell / 2]);
          const color = colorAt(scale, sample(values, ll.lat, ll.lng));
          if (!color) continue;
          const k = (r * cols + col) * 4;
          image.data[k] = color[0];
          image.data[k + 1] = color[1];
          image.data[k + 2] = color[2];
          image.data[k + 3] = Math.round(color[3] * 255);
        }
      }
      offCtx.putImageData(image, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(off, 0, 0, w, h);
    };
    drawRef.current = draw;

    const fetchGrid = async () => {
      const b = map.getBounds();
      const bounds = {
        south: Math.max(-85, b.getSouth()),
        north: Math.min(85, b.getNorth()),
        west: Math.max(-180, b.getWest()),
        east: Math.min(180, b.getEast()),
      };
      onStatus?.({ loading: true });
      try {
        const grid = await load(bounds);
        if (cancelled) return;
        gridRef.current = grid;
        draw();
        onStatus?.({ loading: false, grid });
      } catch (error) {
        if (!cancelled) onStatus?.({ loading: false, error });
      }
    };

    const onMoveStart = () => {
      canvas.style.opacity = '0';
    };
    const onMoveEnd = () => {
      draw();
      canvas.style.opacity = '1';
      clearTimeout(timer);
      timer = setTimeout(fetchGrid, 500);
    };

    map.on('movestart', onMoveStart);
    map.on('moveend', onMoveEnd);
    map.on('resize', draw);
    fetchGrid();

    return () => {
      cancelled = true;
      clearTimeout(timer);
      map.off('movestart', onMoveStart);
      map.off('moveend', onMoveEnd);
      map.off('resize', draw);
      canvas.remove();
      gridRef.current = null;
    };
  }, [map, load, variable, scale, onStatus, cell]);

  useEffect(() => {
    frameRef.current = frame;
    drawRef.current();
  }, [frame]);

  return null;
}
