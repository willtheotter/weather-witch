import { useMemo } from 'react';
import { useMap } from 'react-leaflet';

/**
 * Groups markers that would overlap on screen. Below `maxZoom` items within
 * `cellPx` pixels of each other become one cluster; at or above it every item
 * stands alone. Returns [{ items, latitude, longitude }] (single items included).
 */
export function useClusters(items, zoom, { maxZoom = 7, cellPx = 46 } = {}) {
  const map = useMap();
  return useMemo(() => {
    if (!items?.length) return [];
    if (zoom >= maxZoom) return items.map((item) => ({ items: [item], latitude: item.latitude, longitude: item.longitude }));
    const cells = new Map();
    for (const item of items) {
      const p = map.project([item.latitude, item.longitude], zoom);
      const key = `${Math.floor(p.x / cellPx)}:${Math.floor(p.y / cellPx)}`;
      const cell = cells.get(key) ?? { items: [], lat: 0, lon: 0 };
      cell.items.push(item);
      cell.lat += item.latitude;
      cell.lon += item.longitude;
      cells.set(key, cell);
    }
    return [...cells.values()].map((c) => ({ items: c.items, latitude: c.lat / c.items.length, longitude: c.lon / c.items.length }));
  }, [items, zoom, maxZoom, cellPx, map]);
}
