import { useEffect, useLayoutEffect, useState } from 'react';
import { skyFor } from '../lib/scene.js';

const query = () => window.matchMedia('(prefers-color-scheme: light)');

/**
 * Theme preference: 'sky' (follow the live weather), 'light' or 'dark'.
 * In sky mode the text tone and accent color come from the current scene.
 * Returns 'light' | 'dark' for maps and charts.
 */
export function useResolvedTheme(preference, scene) {
  const [systemLight, setSystemLight] = useState(() => query().matches);
  useEffect(() => {
    const mq = query();
    const onChange = (e) => setSystemLight(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const live = preference === 'sky';
  const resolved = live ? scene?.tone ?? (systemLight ? 'light' : 'dark') : preference;
  const sky = live && scene ? skyFor(scene) : null;

  const accent = sky?.accent;
  const topColor = sky?.stops[0];
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = resolved;
    // Set as soon as Live sky is chosen, not when the scene arrives: the
    // panels' sky styling changes their padding, so waiting would shift the
    // page once the forecast loads.
    if (live) root.dataset.sky = 'live';
    else delete root.dataset.sky;
    if (accent) root.style.setProperty('--ember', accent);
    else root.style.removeProperty('--ember');
    const meta = document.querySelectorAll('meta[name="theme-color"]');
    meta.forEach((m) => {
      if (topColor) m.setAttribute('content', topColor);
    });
  }, [resolved, live, accent, topColor]);

  return resolved;
}

const VARS = ['night', 'surface', 'moonlight', 'mist', 'ember', 'frost', 'rain', 'line'];

/** Reads the CSS color tokens for charts and canvas drawing. `key` changes whenever the tokens might. */
export function useThemeColors(key) {
  const [colors, setColors] = useState(() => readColors());
  useLayoutEffect(() => {
    setColors(readColors());
  }, [key]);
  return colors;
}

function readColors() {
  const style = getComputedStyle(document.documentElement);
  return Object.fromEntries(VARS.map((v) => [v, style.getPropertyValue(`--${v}`).trim()]));
}

// Each time page has its own accent: candle-amber for the past, violet for the
// future. The present keeps the live sky's accent. Matches pages.css.
const TIME_ACCENTS = {
  past: { dark: '#c9a26b', light: '#8a6326' },
  future: { dark: '#a99bff', light: '#5b49c9' },
};

/** Chart colors for a page: the theme colors with `ember` swapped for the page accent. */
export function pageColors(colors, time, theme) {
  const accent = TIME_ACCENTS[time]?.[theme === 'light' ? 'light' : 'dark'];
  return accent ? { ...colors, ember: accent } : colors;
}
