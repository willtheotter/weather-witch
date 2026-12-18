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
import { useMemo } from 'react';
import { getFrontSteps } from '../../data/providers/fronts';
import { CENTER_TYPES, FRONTS_CREDIT, FRONTS_LESSON, FRONT_TYPES, stepLabel } from '../frontTypes.js';
import { useLayerClick, useMapImage, useSourceLayers } from './hooks.js';
import { useSteps } from './useSteps.js';
import { useInfoPopup } from './infoPopup.js';

/** Now plus forecast days 1-3, loaded while `enabled`. Returns { steps, loading, error }. */
export const useFrontSteps = (enabled) => useSteps(getFrontSteps, enabled);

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

/**
 *   step:    the FrontMap to show (now or a forecast day)
 *   onLearn(lessonId): open the Learn lesson in the app
 */
export default function FrontsLayer({ step, onLearn }) {
  const { lines, centers } = useMemo(() => frontsGeoJSON(step), [step]);
  useMapImage('front-cold', ICON, DRAW['front-cold']);
  useMapImage('front-warm', ICON, DRAW['front-warm']);
  useMapImage('front-occluded', ICON, DRAW['front-occluded']);
  useMapImage('front-stationary', ICON, DRAW['front-stationary']);
  useMapImage('front-stationary-dash', [64, 8], drawStationaryDash);

  useSourceLayers('fronts', { type: 'geojson', data: lines, attribution: FRONTS_CREDIT }, LINE_LAYERS, 'marker');
  useSourceLayers('fronts-pressure', { type: 'geojson', data: centers }, CENTER_LAYERS, 'marker');

  const show = useInfoPopup({ onLearn, resetOn: step });
  const link = { text: 'Learn how fronts work', lesson: FRONTS_LESSON };

  useLayerClick('fronts-hit', (feature, e) => {
    const t = FRONT_TYPES[feature.properties.type];
    if (t) show(e.lngLat, { title: t.label, explainer: t.explainer, extra: stepLabel(step), link });
  });
  useLayerClick('fronts-centers', (feature, e) => {
    const c = CENTER_TYPES[feature.properties.kind];
    if (!c) return;
    const p = feature.properties.pressure;
    show(e.lngLat, { title: `${c.label}${p ? `, ${p} hPa` : ''}`, explainer: c.explainer, extra: stepLabel(step), link });
  });

  return null;
}
