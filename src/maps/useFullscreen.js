// Full screen for one element (the map stage, not the whole page).
//
// Where the browser can put an element in full screen (desktop browsers,
// iPad Safari with the webkit prefix) we use the Fullscreen API. Where it
// can't (iPhone Safari only allows video), or when the request is refused, the
// element becomes a fixed overlay sized to the screen instead, with the page
// behind it locked from scrolling. Either way the state is kept in the URL
// (&fs=1), Esc leaves, and focus goes back to the button that opened it.
import { useCallback, useEffect, useRef, useState } from 'react';

const KEY = 'fs';

/** The element in native full screen, with Safari's prefixed name. */
export const fullscreenElement = (doc = document) => doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;

/** Whether this browser can put an element (not just a video) in full screen. */
export function nativeFullscreenSupported(doc = typeof document === 'undefined' ? null : document) {
  if (!doc) return false;
  return Boolean(doc.fullscreenEnabled ?? doc.webkitFullscreenEnabled);
}

function requestNative(el) {
  const request = el.requestFullscreen ?? el.webkitRequestFullscreen;
  if (!request) return Promise.reject(new Error('Full screen is not supported'));
  // Old Safari returns nothing rather than a promise.
  return Promise.resolve(request.call(el, { navigationUI: 'hide' }));
}

function exitNative(doc = document) {
  const exit = doc.exitFullscreen ?? doc.webkitExitFullscreen;
  return Promise.resolve(exit?.call(doc)).catch(() => undefined);
}

export function readFullscreenParam(search = window.location.search) {
  return new URLSearchParams(search).get(KEY) === '1';
}

export function writeFullscreenParam(on) {
  const url = new URL(window.location.href);
  if (on) url.searchParams.set(KEY, '1');
  else url.searchParams.delete(KEY);
  window.history.replaceState(window.history.state, '', url);
}

/**
 * targetRef: the element to show full screen.
 * Returns { mode: 'off' | 'native' | 'overlay', active, toggle, enter, exit, buttonRef, closeRef }.
 * Put buttonRef on the button that toggles it, so focus returns there on exit,
 * and closeRef on the ✕ inside the stage, which takes focus on the way in.
 */
export function useFullscreen(targetRef) {
  // A shared link with &fs=1 opens as the overlay: the API needs a click.
  const [mode, setMode] = useState(() => (typeof window !== 'undefined' && readFullscreenParam() ? 'overlay' : 'off'));
  const buttonRef = useRef(null);
  const closeRef = useRef(null);
  const active = mode !== 'off';
  const wasActive = useRef(active);

  // Native full screen ends on Esc or the browser's own controls: follow it.
  useEffect(() => {
    const onChange = () => {
      const el = targetRef.current;
      const isOurs = Boolean(el) && fullscreenElement() === el;
      setMode((m) => (isOurs ? 'native' : m === 'native' ? 'off' : m));
    };
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('webkitfullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('webkitfullscreenchange', onChange);
    };
  }, [targetRef]);

  const enter = useCallback(() => {
    const el = targetRef.current;
    if (!el) return;
    if (!nativeFullscreenSupported()) {
      setMode('overlay');
      return;
    }
    // The change event sets 'native'; a refusal (permissions, iframe) falls back.
    requestNative(el).catch(() => setMode('overlay'));
  }, [targetRef]);

  const exit = useCallback(() => {
    if (fullscreenElement()) exitNative();
    setMode('off');
  }, []);

  const toggle = useCallback(() => (active ? exit() : enter()), [active, enter, exit]);

  // The overlay: lock the page behind it and let Esc close it.
  useEffect(() => {
    if (mode !== 'overlay') return undefined;
    const { body, documentElement: html } = document;
    const saved = [body.style.overflow, html.style.overflow];
    body.style.overflow = 'hidden';
    html.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') setMode('off'); // like native full screen, Esc always leaves
    };
    window.addEventListener('keydown', onKey);
    return () => {
      [body.style.overflow, html.style.overflow] = saved;
      window.removeEventListener('keydown', onKey);
    };
  }, [mode]);

  // Keep &fs=1 in the URL, and hand focus back to the button on the way out.
  useEffect(() => {
    writeFullscreenParam(active);
    // Focus moves into the full-screen stage (the page behind is out of reach) and back out after.
    if (!wasActive.current && active) requestAnimationFrame(() => closeRef.current?.focus({ preventScroll: true }));
    if (wasActive.current && !active) buttonRef.current?.focus({ preventScroll: true });
    wasActive.current = active;
  }, [active]);

  // Leaving the page (another tab) while in native full screen.
  useEffect(() => () => fullscreenElement() && exitNative(), []);

  return { mode, active, toggle, enter, exit, buttonRef, closeRef };
}
