// A small popup that explains a map feature: what it is, what it means, an
// optional detail line, and a link to learn more (a Learn lesson in the app,
// or a page at the source). One at a time; it closes when `resetOn` changes
// or the layer goes away.
import { useEffect, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
import { MAP_KEYS } from '../../lib/urlState.js';
import { useGLMap } from './GLMap.jsx';

/** A link to a Learn lesson for this place and units (the map's own parameters stay behind). */
export function lessonHref(lesson) {
  const url = new URL(window.location.href);
  for (const k of MAP_KEYS) url.searchParams.delete(k);
  url.searchParams.set('tab', 'learn');
  url.searchParams.set('lesson', lesson);
  return url.toString();
}

/**
 * content: { title, explainer, extra?, lines?: string[],
 *            link?: { text, lesson } | { text, href } }
 * onLearn(lessonId) opens a lesson in the app; ctrl/cmd-click still opens a new tab.
 */
export function popupContent({ title, explainer, extra, lines = [], link }, onLearn) {
  const root = document.createElement('div');
  root.className = 'front-popup-body';
  const h = document.createElement('strong');
  h.textContent = title;
  root.append(h);
  for (const [text, className] of [[explainer], ...lines.map((l) => [l, 'front-popup-line']), [extra, 'front-popup-extra']]) {
    if (!text) continue;
    const p = document.createElement('p');
    if (className) p.className = className;
    p.textContent = text;
    root.append(p);
  }
  if (link) {
    const a = document.createElement('a');
    a.textContent = link.text;
    if (link.lesson) {
      a.href = lessonHref(link.lesson);
      a.addEventListener('click', (e) => {
        if (!onLearn || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        onLearn(link.lesson);
      });
    } else {
      a.href = link.href;
      a.target = '_blank';
      a.rel = 'noopener';
    }
    root.append(a);
  }
  return root;
}

const POPUP_WIDTH = 280;
const EDGE = 8;

/**
 * MapLibre puts a popup beside the point, on whichever side has more room.
 * A phone's map is too narrow for either side, so there it goes above or
 * below the point instead, slid sideways to stay inside the map (its tip
 * hidden when slid off the point).
 */
export function placeOnNarrowMap(map, lngLat) {
  const { width, height } = map.getContainer().getBoundingClientRect();
  if (width >= 480) return { className: 'front-popup' };
  const p = map.project(lngLat);
  const w = Math.min(POPUP_WIDTH, width - 2 * EDGE);
  const center = Math.min(Math.max(p.x, w / 2 + EDGE), width - w / 2 - EDGE);
  const dx = Math.round(center - p.x);
  const anchor = p.y > height / 2 ? 'bottom' : 'top';
  return {
    anchor,
    offset: [dx, anchor === 'bottom' ? -8 : 8],
    maxWidth: `${w}px`,
    className: `front-popup${Math.abs(dx) > 12 ? ' front-popup-slid' : ''}`,
  };
}

/** Returns show(lngLat, content). */
export function useInfoPopup({ onLearn, resetOn } = {}) {
  const { map } = useGLMap();
  const popup = useRef(null);
  const learn = useRef(onLearn);
  learn.current = onLearn;
  useEffect(() => () => popup.current?.remove(), [resetOn, map]);
  return (lngLat, content) => {
    popup.current?.remove();
    popup.current = new maplibregl.Popup({ closeButton: true, maxWidth: `${POPUP_WIDTH}px`, focusAfterOpen: true, ...placeOnNarrowMap(map, lngLat) })
      .setLngLat(lngLat)
      .setDOMContent(popupContent(content, (id) => learn.current?.(id)))
      .addTo(map);
  };
}
