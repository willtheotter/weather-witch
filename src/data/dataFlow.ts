// The data-flow diagram as an SVG string: drawn by the APIs & Data page and
// written into the portfolio export, so both show the same picture. Colors
// come from the page's CSS variables, so it follows the theme. The SVG is
// decorative for screen readers (aria-hidden); FLOW_STEPS in caseStudy.ts is
// the text version, shown beside it.
import type { ApiSource } from './apiSources';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function box(x: number, y: number, w: number, h: number, title: string, lines: string[], accent: string) {
  const text = [
    `<text x="${x + 14}" y="${y + 24}" class="df-title">${esc(title)}</text>`,
    ...lines.map((l, i) => `<text x="${x + 14}" y="${y + 44 + i * 18}" class="df-line">${esc(l)}</text>`),
  ].join('');
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" class="df-box" style="stroke:${accent}"/>${text}`;
}

const arrow = (x1: number, y1: number, x2: number, y2: number, label = '', dashed = false) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="df-arrow${dashed ? ' df-dashed' : ''}" marker-end="url(#df-head)"/>` +
  (label ? `<text x="${(x1 + x2) / 2}" y="${Math.min(y1, y2) - 7}" class="df-label">${esc(label)}</text>` : '');

const HEAD = `<defs><marker id="df-head" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="df-head" style="fill:var(--mist)"/></marker></defs>`;

/**
 * The diagram, wide (side by side) or tall (a trunk with branches, for
 * phones). Pages show one or the other with a media query.
 */
export function dataFlowSvg(sources: ApiSource[], layout: 'wide' | 'tall' = 'wide'): string {
  // Both layouts sit in one page, and an arrowhead defined inside the hidden
  // one may not draw: each gets its own marker id.
  return drawn(sources, layout).replaceAll('df-head"', `df-head-${layout}"`).replaceAll('#df-head)', `#df-head-${layout})`);
}

function drawn(sources: ApiSource[], layout: 'wide' | 'tall'): string {
  const count = (route: ApiSource['route']) => sources.filter((s) => s.route === route).length;
  if (layout === 'tall') {
    const line = (x1: number, y1: number, x2: number, y2: number) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="df-arrow"/>`;
    return `<svg class="df df-tall" viewBox="0 0 360 560" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
${HEAD}
${box(10, 10, 340, 64, 'Your browser', ['page cache · merged requests'], 'var(--ember)')}
${line(30, 74, 30, 516)}
${box(60, 92, 290, 62, `Open APIs (${count('browser')})`, ['asked directly: Open-Meteo, USGS…'], 'var(--frost)')}
${arrow(30, 123, 56, 123)}
${box(60, 176, 290, 62, 'Our Worker', ['keys · User-Agent · budgets · cache'], 'var(--amber)')}
${arrow(30, 207, 56, 207)}
${line(84, 238, 84, 368)}
${box(110, 256, 240, 62, `Keyed, server-side (${count('worker')})`, ['NWS, FIRMS, AirNow, ACIS…'], 'var(--frost)')}
${arrow(84, 287, 106, 287)}
${box(110, 338, 240, 58, 'Worker database', ['storm and hurricane archives'], 'var(--amber)')}
${arrow(84, 367, 106, 367)}
${box(110, 418, 240, 58, `Archives (${count('database')})`, ['loaded ahead from NOAA'], 'var(--frost)')}
${arrow(230, 418, 230, 400, '', true)}
${box(60, 490, 290, 58, `Map tiles (${count('tiles')})`, ['loaded by the map itself'], 'var(--frost)')}
${arrow(30, 516, 56, 516)}
</svg>`;
  }
  return `<svg class="df df-wide" viewBox="0 0 760 340" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
${HEAD}
${box(16, 16, 170, 308, 'Your browser', ['Weather Witch', 'page cache per source', 'merges repeat requests', '“Couldn’t load …”', 'notices'], 'var(--ember)')}
${box(280, 112, 200, 92, 'Our Worker', ['api.weatherwitch.app', 'keys · User-Agent', 'edge cache · budgets'], 'var(--amber)')}
${box(280, 226, 200, 58, 'Worker database', ['storm and hurricane archives'], 'var(--amber)')}
${box(560, 16, 184, 72, `Open APIs (${count('browser')})`, ['Open-Meteo, USGS, NASA…'], 'var(--frost)')}
${box(560, 112, 184, 92, `Server-side (${count('worker')})`, ['keyed or reshaped:', 'NWS, FIRMS, AirNow,', 'ACIS, USGS water…'], 'var(--frost)')}
${box(560, 226, 184, 58, `Archives (${count('database')})`, ['loaded ahead from NOAA'], 'var(--frost)')}
${box(560, 296, 184, 40, `Map tiles (${count('tiles')})`, [], 'var(--frost)')}
${arrow(186, 52, 556, 52, 'direct, cached in the page')}
${arrow(186, 158, 276, 158)}
${arrow(480, 158, 556, 158)}
${arrow(380, 204, 380, 222)}
${arrow(560, 255, 484, 255, '', true)}
${arrow(186, 316, 556, 316, 'loaded by the map')}
</svg>`;
}

/** The diagram's own styles, for pages that don't load the app's CSS. */
export const DATA_FLOW_CSS = `.df{width:100%;height:auto;font-family:var(--body,system-ui,sans-serif)}
.df-box{fill:var(--surface);stroke-width:1.5}
.df-title{fill:var(--moonlight);font-size:15px;font-weight:600}
.df-line{fill:var(--mist);font-size:12.5px}
.df-label{fill:var(--mist);font-size:12px;text-anchor:middle}
.df-arrow{stroke:var(--mist);stroke-width:1.5}
.df-dashed{stroke-dasharray:5 4}
.df-head{fill:var(--mist)}
.df-tall{display:none;max-width:420px;margin:0 auto}
@media (max-width:640px){.df-wide{display:none}.df-tall{display:block}}`;
