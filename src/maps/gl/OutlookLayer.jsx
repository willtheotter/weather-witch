// A day of a risk outlook (severe storms, fire weather or flash floods):
// nested areas, lowest risk underneath, each a translucent fill with a solid
// edge in its level's color (dashed for dry thunderstorms). Tapping an area
// names its level, says what it means and links to the center's discussion.
import { useMemo } from 'react';
import { getOutlook } from '../../data/providers/outlooks';
import { OUTLOOK_LAYERS, outlookDayLabel, outlookPeriod, outlookRows } from '../outlookStyles.js';
import { useLayerClick, useSourceLayers } from './hooks.js';
import { useInfoPopup } from './infoPopup.js';
import { useSteps } from './useSteps.js';

/** Days 1-3 (fire: 1-2) of the outlook for layer `id`, loaded while `enabled`. */
export function useOutlookDays(id, enabled) {
  const kind = OUTLOOK_LAYERS[id]?.kind;
  return useSteps((options) => getOutlook(kind, options), Boolean(enabled && kind));
}

const levelMeaning = (id, code) => outlookRows(id).find((r) => r.code === code)?.meaning ?? '';
const colorOf = (colors) => ['match', ['get', 'code'], ...Object.entries(colors).flat(), '#888888'];

function layersFor(id, colors, opacity) {
  const color = colorOf(colors);
  const dry = ['==', ['get', 'dry'], true];
  return [
    { id: `${id}-fill`, type: 'fill', paint: { 'fill-color': color, 'fill-opacity': ['case', dry, 0.12 * opacity, 0.32 * opacity] } },
    { id: `${id}-edge`, type: 'line', filter: ['!', dry], layout: { 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': 1.8, 'line-opacity': Math.min(1, opacity + 0.15) } },
    { id: `${id}-dry`, type: 'line', filter: dry, layout: { 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': 1.8, 'line-dasharray': [3, 2] } },
  ];
}

/**
 *   id:      'severe' | 'fireOutlook' | 'floodOutlook'
 *   day:     the OutlookDay to draw
 *   opacity: the layer's opacity setting
 */
export default function OutlookLayer({ id, day, opacity = 0.85 }) {
  const style = OUTLOOK_LAYERS[id];
  const data = useMemo(() => ({ type: 'FeatureCollection', features: day?.areas ?? [] }), [day]);
  const layers = useMemo(() => layersFor(id, style.colors, opacity), [id, style, opacity]);
  useSourceLayers(id, { type: 'geojson', data, attribution: style.credit }, layers, 'weather');

  const show = useInfoPopup({ resetOn: day });
  useLayerClick(`${id}-fill`, (_feature, e) => {
    // Areas nest; the highest level at the point is the one that applies.
    const top = (e.features ?? []).reduce((best, f) => (!best || f.properties.level > best.properties.level ? f : best), null);
    if (!top) return;
    const level = top.properties;
    show(e.lngLat, {
      title: `${style.product}: ${level.label}`,
      explainer: levelMeaning(id, level.code),
      extra: `${outlookDayLabel(day)} · ${outlookPeriod(day)}`,
      link: style.link(day.day),
    });
  });
  return null;
}
