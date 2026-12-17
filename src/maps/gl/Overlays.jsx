// Overlays on the MapLibre map: GOES clouds, the night side, city
// temperatures and saved places.
import { useEffect, useMemo, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import { cloudTileUrl } from '../../data/providers/radar';
import { nightPolygon } from '../../lib/sun.js';
import { CITIES, CITY_MIN_ZOOM, loadCityTemps } from '../cities.js';
import { getPointsNow } from '../../api/openMeteo.js';
import { placeKey } from '../../places/useSavedPlaces.js';
import { useAsync } from '../../hooks/useAsync.js';
import { describeWeather } from '../../utils/weatherCodes.js';
import { iconSvg } from '../../components/icons/Icon.jsx';
import { useGLMap } from './GLMap.jsx';
import { useSourceLayers } from './hooks.js';

export const GOES_CREDIT = 'Satellite: NOAA GOES via <a href="https://mesonet.agron.iastate.edu/" target="_blank" rel="noopener">Iowa Environmental Mesonet</a>';
export const satelliteFor = (longitude) => (longitude < -105 ? 'west' : 'east');

/**
 * Keeps only the clouds in a GOES infrared tile: warm ground is dark grey,
 * cold cloud tops are bright (and the coldest are tinted), so brightness and
 * tint become opacity, drawn in soft white and lavender. Does what the old CSS "screen" blend did, which
 * MapLibre layers can't do.
 */
export function cloudsOnly(pixels) {
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    const max = Math.max(r, g, b);
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    const tint = max ? (max - Math.min(r, g, b)) / max : 0;
    const cold = tint > 0.35;
    const alpha = Math.max(Math.min(1, Math.max(0, (lum - 0.42) / 0.38)), cold ? 0.7 : 0);
    // Soft white clouds; the coldest (tinted) tops in the theme's pale lavender, not neon.
    const [cr, cg, cb] = cold ? [214, 196, 248] : [236, 238, 246];
    pixels[i] = cr;
    pixels[i + 1] = cg;
    pixels[i + 2] = cb;
    pixels[i + 3] = Math.round(pixels[i + 3] * alpha);
  }
  return pixels;
}

const PROTOCOL = 'wwclouds';
let registered = false;
function registerCloudProtocol() {
  if (registered) return;
  registered = true;
  maplibregl.addProtocol(PROTOCOL, async (params, abort) => {
    const res = await fetch(`https://${params.url.slice(PROTOCOL.length + 3)}`, { signal: abort.signal });
    if (!res.ok) throw new Error(`Cloud tile ${res.status}`);
    const bitmap = await createImageBitmap(await res.blob());
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    const image = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
    cloudsOnly(image.data);
    ctx.putImageData(image, 0, 0);
    const blob = await canvas.convertToBlob({ type: 'image/png' });
    return { data: await blob.arrayBuffer() };
  });
}

/** GOES infrared clouds over the map (about every 5 minutes), clouds only. */
export function CloudsLayer({ satellite = 'west', opacity = 0.8 }) {
  registerCloudProtocol();
  const tiles = [cloudTileUrl(satellite).replace(/^https:\/\//, `${PROTOCOL}://`)];
  useSourceLayers(
    `clouds-${satellite}`,
    { type: 'raster', tiles, tileSize: 256, maxzoom: 9, attribution: GOES_CREDIT },
    [{ id: `clouds-${satellite}`, type: 'raster', paint: { 'raster-opacity': opacity, 'raster-fade-duration': 0 } }],
    'weather'
  );
  return null;
}

/** The night side of the Earth, refreshed every 5 minutes. */
export function NightShade() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 5 * 60 * 1000);
    return () => clearInterval(id);
  }, []);
  const data = useMemo(() => {
    const ring = nightPolygon(now).map(([lat, lon]) => [lon, lat]);
    return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]]] } };
  }, [now]);
  useSourceLayers('night', { type: 'geojson', data }, [{ id: 'night', type: 'fill', paint: { 'fill-color': '#0b1030', 'fill-opacity': 0.28, 'fill-antialias': false } }], 'polygon');
  return null;
}

/** "72°" at cities for the hour the map shows; more cities as you zoom in. */
export function CityTemps({ units, time }) {
  const temps = useAsync(() => loadCityTemps(units), [units]);
  const rows = useMemo(() => (Array.isArray(temps.data) ? temps.data : temps.data ? [temps.data] : []), [temps.data]);
  const data = useMemo(() => {
    const target = time ?? Date.now() / 1000;
    const features = CITIES.flatMap(([name, lat, lon, tier], i) => {
      const h = rows[i]?.hourly;
      if (!h?.time?.length) return [];
      let best = 0;
      for (let k = 1; k < h.time.length; k++) if (Math.abs(h.time[k] - target) < Math.abs(h.time[best] - target)) best = k;
      const t = h.temperature_2m?.[best];
      return Number.isFinite(t) ? [{ type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties: { name, tier, label: `${Math.round(t)}°` } }] : [];
    });
    return { type: 'FeatureCollection', features };
  }, [rows, time]);
  // One layer per tier, each from its own zoom (MapLibre zooms: one below Leaflet's).
  const layers = [1, 2, 3].map((tier) => ({
    id: `city-temps-${tier}`,
    type: 'symbol',
    minzoom: Math.max(0, CITY_MIN_ZOOM[tier] - 1),
    filter: ['==', ['get', 'tier'], tier],
    layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-offset': [0, -1.2] },
    paint: { 'text-color': '#f4efe6', 'text-halo-color': 'rgba(10, 12, 40, 0.85)', 'text-halo-width': 1.5 },
  }));
  useSourceLayers('city-temps', rows.length ? { type: 'geojson', data } : null, layers, 'marker');
  return null;
}

const escape = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Saved places as pins with the live temperature; activate one to switch to it. */
export function SavedPlaces({ places, units, current, onPlace }) {
  const { map } = useGLMap();
  const others = useMemo(() => places.filter((p) => !current || placeKey(p) !== placeKey(current)), [places, current]);
  const key = others.map(placeKey).join('|');
  const now = useAsync(() => (others.length ? getPointsNow(others, units) : Promise.resolve([])), [key, units]);

  useEffect(() => {
    if (!map) return undefined;
    const markers = others.map((p, i) => {
      const c = now.data?.[i]?.current;
      const sky = c ? describeWeather(c.weather_code, c.is_day === 1) : null;
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'saved-pin';
      el.setAttribute('aria-label', `${p.name}${sky ? `, ${sky.label.toLowerCase()}` : ''}${Number.isFinite(c?.temperature_2m) ? `, ${Math.round(c.temperature_2m)}°` : ''}. Switch to this place.`);
      el.innerHTML = `<span class="saved-pin-body"><b>${sky?.icon ? `${iconSvg(sky.icon, 14)} ` : ''}${Number.isFinite(c?.temperature_2m) ? `${Math.round(c.temperature_2m)}°` : '…'}</b><small>${escape(p.name)}</small></span>`;
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        onPlace?.(p);
      });
      return new maplibregl.Marker({ element: el, anchor: 'top-left' }).setLngLat([p.longitude, p.latitude]).addTo(map);
    });
    return () => markers.forEach((m) => m.remove());
  }, [map, others, now.data, onPlace]);
  return null;
}
