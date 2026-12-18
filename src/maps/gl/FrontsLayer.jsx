// Weather fronts, troughs and pressure centers in the standard symbols:
// cold = blue with triangles, warm = red with semicircles, stationary =
// alternating red and blue with symbols on opposite sides, occluded =
// purple with both, trough = dashed. H and L mark highs and lows, with their
// pressure when the source gives it.
//
// Symbols are icons placed along each line. MapLibre turns a line-placed icon
// so its x axis follows the line's direction, which puts the top of the image
// on the left of travel; WPC draws every front with its symbols on the left of
// travel, so each icon is drawn pointing up from its middle.
import { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import { getFrontSteps } from '../../data/providers/fronts';
import { CENTER_TYPES, FRONTS_CREDIT, FRONTS_LESSON, FRONT_TYPES, stepLabel } from '../frontTypes.js';
import { useGLMap } from './GLMap.jsx';
import { useLayerClick, useMapImage, useSourceLayers } from './hooks.js';
import { useRefreshKey } from '../refresh.js';
import { MAP_KEYS } from '../../lib/urlState.js';

/**
 * Now plus forecast days 1-3, loaded while `enabled`. Keeps the old steps on
 * screen while a refresh loads. Returns { steps, loading, error }.
 */
export function useFrontSteps(enabled) {
  const refreshKey = useRefreshKey();
  const [state, setState] = useState({ steps: null, loading: false, error: null });
  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    getFrontSteps({ signal: controller.signal }).then(
      (steps) => setState({ steps, loading: false, error: null }),
      (error) => error?.name !== 'AbortError' && setState((s) => ({ ...s, loading: false, error }))
    );
    return () => controller.abort();
  }, [enabled, refreshKey]);
  return state;
}

/** Time-slider frames for the steps: "now" for the analysis, forecast for the days. */
export const frontFrames = (steps) =>
  (steps ?? []).map((s) => ({ time: Math.round(s.valid / 1000), kind: s.step === 'now' ? 'now' : 'forecast', label: stepLabel(s) }));

// ----- symbols, drawn at twice their display size -----
// Each icon is one stretch of line: the line runs along the middle, the
// symbol stands on it, pointing up (the left of travel, where WPC puts it).
const ICON = 56;
const MID = ICON / 2;
const triangle = (ctx, x0, x1, height, color) => {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x0, MID + 1);
  ctx.lineTo(x1, MID + 1);
  ctx.lineTo((x0 + x1) / 2, MID - height);
  ctx.closePath();
  ctx.fill();
};
/** A half disc on the line: up (left of travel) or down (right). */
const semicircle = (ctx, cx, r, color, up = true) => {
  ctx.fillStyle = color;
  ctx.beginPath();
  if (up) ctx.arc(cx, MID + 1, r, Math.PI, 0);
  else ctx.arc(cx, MID - 1, r, 0, Math.PI);
  ctx.closePath();
  ctx.fill();
};
const DRAW = {
  'front-cold': (ctx) => triangle(ctx, 14, 42, 20, FRONT_TYPES.cold.color),
  'front-warm': (ctx) => semicircle(ctx, MID, 13, FRONT_TYPES.warm.color),
  'front-occluded': (ctx) => {
    triangle(ctx, 2, 26, 17, FRONT_TYPES.occluded.color);
    semicircle(ctx, 42, 11, FRONT_TYPES.occluded.color);
  },
  // Cold triangles on one side, warm semicircles on the other.
  'front-stationary': (ctx) => {
    triangle(ctx, 2, 26, 17, FRONT_TYPES.stationary.color2);
    semicircle(ctx, 42, 11, FRONT_TYPES.stationary.color, false);
  },
};
/** Alternating red and blue dashes for the stationary front's line. */
const drawStationaryDash = (ctx, w, h) => {
  ctx.fillStyle = FRONT_TYPES.stationary.color;
  ctx.fillRect(0, 0, w / 2, h);
  ctx.fillStyle = FRONT_TYPES.stationary.color2;
  ctx.fillRect(w / 2, 0, w / 2, h);
};

const isType = (t) => ['==', ['get', 'type'], t];
const symbolsFor = (type, image) => ({
  id: `fronts-${type}-symbols`,
  type: 'symbol',
  filter: isType(type),
  layout: {
    'symbol-placement': 'line',
    'symbol-spacing': 24,
    'icon-image': image,
    'icon-allow-overlap': true,
    'icon-ignore-placement': true,
    // Never flip a symbol to keep it upright: that would put it on the wrong side.
    'icon-keep-upright': false,
    'icon-rotation-alignment': 'map',
    'icon-pitch-alignment': 'map',
  },
});

const LINE_LAYERS = [
  // A dark casing keeps every front readable over radar and grids.
  { id: 'fronts-casing', type: 'line', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#0b0a18', 'line-width': 5.5, 'line-opacity': 0.55 } },
  ...['cold', 'warm', 'occluded'].map((t) => ({ id: `fronts-${t}`, type: 'line', filter: isType(t), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': FRONT_TYPES[t].color, 'line-width': 3 } })),
  { id: 'fronts-stationary', type: 'line', filter: isType('stationary'), layout: { 'line-join': 'round' }, paint: { 'line-pattern': 'front-stationary-dash', 'line-width': 3 } },
  { id: 'fronts-trough', type: 'line', filter: isType('trough'), layout: { 'line-cap': 'butt', 'line-join': 'round' }, paint: { 'line-color': FRONT_TYPES.trough.color, 'line-width': 2.5, 'line-dasharray': [2.5, 2] } },
  symbolsFor('cold', 'front-cold'),
  symbolsFor('warm', 'front-warm'),
  symbolsFor('occluded', 'front-occluded'),
  symbolsFor('stationary', 'front-stationary'),
  // A wide invisible line makes fronts easy to tap.
  { id: 'fronts-hit', type: 'line', paint: { 'line-color': '#000', 'line-width': 18, 'line-opacity': 0 } },
];

const CENTER_LAYERS = [
  {
    id: 'fronts-centers',
    type: 'symbol',
    layout: {
      'text-field': ['format', ['get', 'letter'], {}, ['get', 'below'], { 'font-scale': 0.55 }],
      'text-font': ['Noto Sans Bold'],
      'text-size': 24,
      'text-line-height': 1,
      'text-allow-overlap': false,
      'text-padding': 4,
    },
    paint: {
      'text-color': ['match', ['get', 'kind'], 'high', CENTER_TYPES.high.color, CENTER_TYPES.low.color],
      'text-halo-color': '#0b0a18',
      'text-halo-width': 1.6,
    },
  },
];

const EMPTY = { type: 'FeatureCollection', features: [] };

/** One step (now, or a forecast day) as GeoJSON for the line and center sources. */
export function frontsGeoJSON(step) {
  if (!step) return { lines: EMPTY, centers: EMPTY };
  return {
    lines: {
      type: 'FeatureCollection',
      features: step.fronts.map((f, i) => ({ type: 'Feature', id: i, geometry: { type: 'LineString', coordinates: f.coords }, properties: { type: f.type } })),
    },
    centers: {
      type: 'FeatureCollection',
      features: step.centers.map((c, i) => ({
        type: 'Feature',
        id: i,
        geometry: { type: 'Point', coordinates: [c.lon, c.lat] },
        properties: { kind: c.kind, letter: CENTER_TYPES[c.kind].letter, below: c.pressure ? `\n${c.pressure}` : '', pressure: c.pressure ?? '' },
      })),
    },
  };
}

/** The popup's content: what it is, what it means, and where to learn more. */
function popupContent({ title, explainer, extra }, onLearn) {
  const root = document.createElement('div');
  root.className = 'front-popup-body';
  const h = document.createElement('strong');
  h.textContent = title;
  const p = document.createElement('p');
  p.textContent = explainer;
  root.append(h, p);
  if (extra) {
    const e = document.createElement('p');
    e.className = 'front-popup-extra';
    e.textContent = extra;
    root.append(e);
  }
  const a = document.createElement('a');
  // The same place and units, on Learn (the map's own parameters stay behind).
  const url = new URL(window.location.href);
  for (const k of MAP_KEYS) url.searchParams.delete(k);
  url.searchParams.set('tab', 'learn');
  url.searchParams.set('lesson', FRONTS_LESSON);
  a.href = url.toString();
  a.textContent = 'Learn how fronts work';
  a.addEventListener('click', (e) => {
    if (!onLearn || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // new tab: follow the link
    e.preventDefault();
    onLearn(FRONTS_LESSON);
  });
  root.append(a);
  return root;
}

/**
 *   step:    the FrontMap to show (now or a forecast day)
 *   onLearn(lessonId): open the Learn lesson in the app
 */
export default function FrontsLayer({ step, onLearn }) {
  const { map } = useGLMap();
  const { lines, centers } = useMemo(() => frontsGeoJSON(step), [step]);
  useMapImage('front-cold', ICON, DRAW['front-cold']);
  useMapImage('front-warm', ICON, DRAW['front-warm']);
  useMapImage('front-occluded', ICON, DRAW['front-occluded']);
  useMapImage('front-stationary', ICON, DRAW['front-stationary']);
  useMapImage('front-stationary-dash', [64, 8], drawStationaryDash);

  useSourceLayers('fronts', { type: 'geojson', data: lines, attribution: FRONTS_CREDIT }, LINE_LAYERS, 'marker');
  useSourceLayers('fronts-pressure', { type: 'geojson', data: centers }, CENTER_LAYERS, 'marker');

  // One popup at a time; it closes when the step changes or the layer goes.
  const popup = useRef(null);
  const learn = useRef(onLearn);
  learn.current = onLearn;
  const show = (lngLat, content) => {
    popup.current?.remove();
    popup.current = new maplibregl.Popup({ closeButton: true, maxWidth: '280px', className: 'front-popup', focusAfterOpen: true })
      .setLngLat(lngLat)
      .setDOMContent(popupContent(content, (id) => learn.current?.(id)))
      .addTo(map);
  };
  useEffect(() => () => popup.current?.remove(), [step, map]);

  useLayerClick('fronts-hit', (feature, e) => {
    const t = FRONT_TYPES[feature.properties.type];
    if (t) show(e.lngLat, { title: t.label, explainer: t.explainer, extra: stepLabel(step) });
  });
  useLayerClick('fronts-centers', (feature, e) => {
    const c = CENTER_TYPES[feature.properties.kind];
    if (!c) return;
    const p = feature.properties.pressure;
    show(e.lngLat, { title: `${c.label}${p ? `, ${p} hPa` : ''}`, explainer: c.explainer, extra: stepLabel(step) });
  });

  return null;
}
