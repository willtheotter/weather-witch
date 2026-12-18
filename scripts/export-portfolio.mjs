// Writes the Light Me Up Studios portfolio piece from the same data the
// APIs & Data page uses:
//   portfolio/apis-and-data.html          standalone page, no scripts or outside files
//   portfolio/weather-witch-case-study.md the case study
// Measured results come from portfolio/metrics.json (kept by hand from real
// runs), so the write-up never states a number nobody measured.
//
// Run: npm run portfolio   (Node 22.6+ loads the .ts data files directly)
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { API_SOURCES, CATEGORY_LABEL, ROUTE_LABEL, sourceStats } from '../src/data/apiSources.ts';
import { FLOW_STEPS, INTRO, LESSONS } from '../src/data/caseStudy.ts';
import { dataFlowSvg, DATA_FLOW_CSS } from '../src/data/dataFlow.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'portfolio');
mkdirSync(out, { recursive: true });

const metricsFile = join(out, 'metrics.json');
const metrics = existsSync(metricsFile) ? JSON.parse(readFileSync(metricsFile, 'utf8')) : { results: [] };
const stats = sourceStats();
const SITE = 'https://weatherwitch.app';
const LIVE = `${SITE}/?tab=data`;
const STUDIO = 'https://lightmeupwill.com/';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const KEY = { none: 'None', secret: 'Yes, kept in the Worker', optional: 'Optional (raises the limit)' };
const date = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

// ---------- HTML ----------

const card = (s) => `<article class="card" aria-labelledby="api-${s.id}">
<h4 id="api-${s.id}"><a href="${esc(s.homepage)}">${esc(s.name)}</a></h4>
<p class="org">${esc(s.org)}</p>
<p>${esc(s.uses)}</p>
<dl>
<div><dt>How it’s reached</dt><dd>${esc(ROUTE_LABEL[s.route])}</dd></div>
<div><dt>Key</dt><dd>${esc(KEY[s.key])}</dd></div>
<div><dt>Free limit</dt><dd>${esc(s.limit)}</dd></div>
<div><dt>Cached for</dt><dd>${esc(s.cache)}</dd></div>
<div><dt>License</dt><dd>${esc(s.license)}</dd></div>
${s.credit ? `<div><dt>Credit</dt><dd>${esc(s.credit)}</dd></div>` : ''}
</dl>
${s.note ? `<p class="note">${esc(s.note)}</p>` : ''}
<p class="terms"><a href="${esc(s.terms)}">Terms and limits<span class="sr"> for ${esc(s.name)}</span></a> · ${s.checked ? `checked ${date(s.checked)}` : 'not confirmed (page needed a login or JavaScript)'}</p>
</article>`;

const results = metrics.results?.length
  ? `<section aria-labelledby="results"><h2 id="results">Results</h2><ul class="results">${metrics.results
      .map((r) => `<li><strong>${esc(r.value)}</strong> ${esc(r.label)}</li>`)
      .join('')}</ul>${metrics.measured ? `<p class="note">Measured ${esc(date(metrics.measured))}.</p>` : ''}</section>`
  : '';

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>APIs &amp; Data — Weather Witch</title>
<meta name="description" content="How Weather Witch is built on ${stats.total} free public APIs: the data flow, every source’s limits and terms, and lessons learned. A Light Me Up Studios case study.">
<style>
:root{--night:#0c1430;--surface:#17214a;--moonlight:#f1ece0;--mist:#b9bdd6;--ember:#c7adf5;--amber:#f5b544;--frost:#9ec5e8;--line:rgba(241,236,224,.16);--body:Inter,system-ui,-apple-system,"Segoe UI",sans-serif;--display:"Iowan Old Style",Georgia,serif;color-scheme:dark}
@media (prefers-color-scheme:light){:root{--night:#f4f2fa;--surface:#fff;--moonlight:#1c1838;--mist:#4d4970;--ember:#5b2c83;--amber:#8a5a00;--frost:#2f6fa8;--line:rgba(28,24,56,.16);color-scheme:light}}
*{box-sizing:border-box}
body{margin:0;background:var(--night);color:var(--moonlight);font:16px/1.6 var(--body)}
a{color:var(--ember);text-underline-offset:.15em}
a:focus-visible{outline:3px solid var(--amber);outline-offset:2px;border-radius:3px}
.skip{position:absolute;left:-999px;top:0;padding:.6rem 1rem;background:var(--surface)}
.skip:focus{left:1rem}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
header,main,footer{max-width:72rem;margin:0 auto;padding:0 1.25rem}
header{padding-top:2.5rem}
h1,h2,h3{font-family:var(--display);font-weight:600;line-height:1.2}
h1{font-size:clamp(2rem,5vw,3rem);margin:.25rem 0 .75rem}
h2{font-size:1.6rem;margin:2.75rem 0 .75rem}
h3{font-size:1.25rem;margin:2rem 0 .75rem}
h4{margin:0;font-size:1.05rem}
.eyebrow{color:var(--mist);margin:0}
.lead{font-size:1.15rem;max-width:62ch}
p{max-width:70ch}
.stats,.results{display:flex;flex-wrap:wrap;gap:.5rem;padding:0;list-style:none}
.stats li,.results li{padding:.4rem .8rem;border:1px solid var(--line);border-radius:999px;background:var(--surface);color:var(--mist)}
.stats strong,.results strong{color:var(--moonlight)}
.flow{margin:1rem 0;padding:.75rem;border:1px solid var(--line);border-radius:12px;background:var(--surface)}
${DATA_FLOW_CSS}
.df-box{fill:var(--night)}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,21rem),1fr));gap:1rem;padding:0;list-style:none}
.cards>li{display:flex}
.card{flex:1;display:flex;flex-direction:column;gap:.5rem;padding:1rem 1.1rem;border:1px solid var(--line);border-radius:14px;background:var(--surface)}
.card p{margin:0}
.org,.note,.terms{color:var(--mist);font-size:.9rem}
.terms{margin-top:auto!important;padding-top:.4rem}
dl{display:grid;gap:.3rem;margin:0;font-size:.92rem}
dl div{display:grid;grid-template-columns:8.5rem 1fr;gap:.75rem}
dt{color:var(--mist)}
dd{margin:0}
ol.lessons h3{margin:0 0 .2rem;font-size:1.1rem}
ol.lessons li+li{margin-top:1rem}
footer{padding:3rem 1.25rem;color:var(--mist)}
@media (max-width:520px){dl div{grid-template-columns:1fr;gap:0}}
@media print{body{background:#fff;color:#000}.card,.flow{break-inside:avoid}}
</style>
</head>
<body>
<a class="skip" href="#main">Skip to the content</a>
<header>
<p class="eyebrow">A <a href="${STUDIO}">Light Me Up Studios</a> case study</p>
<h1>APIs &amp; Data — Weather Witch</h1>
<p class="lead">${esc(INTRO[0])}</p>
<p>${esc(INTRO[1])}</p>
<p><a href="${SITE}">Open Weather Witch</a> · <a href="${LIVE}">See this page live, with each source’s current status</a></p>
</header>
<main id="main">
<ul class="stats" aria-label="At a glance">
<li><strong>${stats.total}</strong> sources from ${stats.orgs} organizations</li>
<li><strong>${stats.browser}</strong> straight from the browser</li>
<li><strong>${stats.worker}</strong> through a Cloudflare Worker</li>
<li><strong>${stats.tiles}</strong> map tile services, <strong>${stats.database}</strong> preloaded archive</li>
<li><strong>${stats.keyed}</strong> keyed, with the keys only in the Worker</li>
</ul>
${results}
<section aria-labelledby="flow"><h2 id="flow">How the data flows</h2>
<figure class="flow">${dataFlowSvg(API_SOURCES, 'wide')}${dataFlowSvg(API_SOURCES, 'tall')}<figcaption class="sr">The steps below describe the diagram.</figcaption></figure>
<ol>${FLOW_STEPS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
</section>
<section aria-labelledby="sources"><h2 id="sources">Every source</h2>
${Object.entries(CATEGORY_LABEL)
  .map(
    ([c, label]) =>
      `<section aria-labelledby="g-${c}"><h3 id="g-${c}">${esc(label)}</h3><ul class="cards">${API_SOURCES.filter((s) => s.category === c)
        .map((s) => `<li>${card(s)}</li>`)
        .join('')}</ul></section>`
  )
  .join('\n')}
</section>
<section aria-labelledby="lessons"><h2 id="lessons">Lessons learned</h2>
<ol class="lessons">${LESSONS.map((l) => `<li><h3>${esc(l.title)}</h3><p>${esc(l.body)}</p></li>`).join('')}</ol>
</section>
</main>
<footer>
<p>Weather Witch is free, with no ads, trackers or accounts. Data belongs to the organizations credited above. Built by <a href="${STUDIO}">Light Me Up Studios</a>.</p>
</footer>
</body>
</html>
`;

// ---------- Markdown ----------

const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const md = `# Weather Witch: building a weather app on ${stats.total} free APIs

*A [Light Me Up Studios](${STUDIO}) case study. Live: [weatherwitch.app](${SITE}) · [APIs & Data page](${LIVE})*

## Overview

${[INTRO[0].replace('This page lists', 'Its APIs & Data page lists'), ...INTRO.slice(1)].join('\n\n')}

- **${stats.total}** sources from ${stats.orgs} organizations
- **${stats.browser}** called straight from the browser, **${stats.worker}** through a Cloudflare Worker, **${stats.tiles}** as map tiles, **${stats.database}** preloaded into the Worker’s database
- **${stats.keyed}** need keys, which live only in the Worker’s secrets

${
  metrics.results?.length
    ? `## Results\n\n${metrics.results.map((r) => `- **${r.value}** ${r.label}`).join('\n')}\n${metrics.measured ? `\n*Measured ${date(metrics.measured)}.*\n` : ''}`
    : ''
}
## Stack

${(metrics.stack ?? ['React 18 and Vite', 'MapLibre GL for maps', 'uPlot for charts', 'TypeScript adapters for every data source', 'Cloudflare Workers, Cache API and D1']).map((s) => `- ${s}`).join('\n')}

## How the data flows

${FLOW_STEPS.map((s, i) => `${i + 1}. ${s}`).join('\n')}

Every provider has one adapter with shared timeouts, retries, a cache lifetime suited to how often its data changes (one minute for alerts, a day for the drought map), and merging of identical requests in flight. A source that fails shows a “Couldn’t load …” notice while the rest of the page carries on.

## Sources

| Source | Used for | Route | Free limit | License |
|---|---|---|---|---|
${API_SOURCES.map((s) => `| [${cell(s.name)}](${s.homepage}) | ${cell(s.uses)} | ${ROUTE_LABEL[s.route]} | ${cell(s.limit)} | ${cell(s.license)} |`).join('\n')}

Terms and limits were read on each provider’s own pages${(() => {
  const d = API_SOURCES.find((s) => s.checked)?.checked;
  return d ? ` on ${date(d)}` : '';
})()}. ${API_SOURCES.filter((s) => !s.checked).length} could not be confirmed (the page needed a login or JavaScript) and are marked as such on the live page.

## Lessons learned

${LESSONS.map((l) => `### ${l.title}\n\n${l.body}`).join('\n\n')}
`;

writeFileSync(join(out, 'apis-and-data.html'), html);
writeFileSync(join(out, 'weather-witch-case-study.md'), md);
console.log(`portfolio/apis-and-data.html (${(html.length / 1024).toFixed(1)} kB), portfolio/weather-witch-case-study.md: ${stats.total} sources`);
