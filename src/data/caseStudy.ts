// The words around the API list: the APIs & Data page's intro and lessons,
// reused by the portfolio export. Plain data (see apiSources.ts for why).

export interface Lesson {
  title: string;
  body: string;
}

export const INTRO = [
  'Weather Witch is built entirely on free, public data: government science agencies, universities and a few open projects. This page lists every outside API it reads, what each one is for, how often we ask, and the terms we use it under.',
  'Most requests go straight from your browser to the source. The ones that need a secret key, an identifying User-Agent or heavy reshaping go through a small Cloudflare Worker of ours, which also caches answers so many readers share one request.',
];

/** How the pieces fit, as an ordered text version of the diagram. */
export const FLOW_STEPS = [
  'Your browser asks open APIs directly (Open-Meteo, USGS earthquakes, NASA EONET, NIFC fires, NOAA tides and river points). Each answer is cached in the page for a set time and identical requests in flight are merged.',
  'For anything that needs a key (NASA FIRMS, AirNow), a User-Agent (National Weather Service) or a lot of shaping (station records, water, wind), the browser asks our Worker at api.weatherwitch.app. Keys live only in the Worker’s secrets.',
  'The Worker caches each answer at the edge and keeps daily budgets for shared limits, such as Open-Meteo calls made from its one IP.',
  'Large archives (NOAA storm events since 1950, hurricane tracks) are loaded into the Worker’s database ahead of time, so looking them up costs no outside call.',
  'Map tiles (base maps, radar, terrain) are loaded by the map itself, straight from each tile server.',
];

export const LESSONS: Lesson[] = [
  {
    title: 'Upstream formats change without notice',
    body: 'The Drought Monitor’s county history switched its field names from D1 to d1. Nothing errored; the timeline just showed zero drought. Every adapter now has a test against a recorded response, and cache keys carry a version so a fix replaces old answers instead of waiting them out.',
  },
  {
    title: 'A station list can look right and be wrong',
    body: 'The nearest long-record station to Denver had data for 1949–65 and from 2025, with a 60-year hole. The Worker now checks that a station’s record is at least 80% complete before using it, tries the next one if not, and remembers its choice for a week.',
  },
  {
    title: 'Free limits are per IP, so where you call from matters',
    body: 'Open-Meteo allows 10,000 calls a day per IP. Calls from readers’ browsers each use their own allowance; calls from our Worker share one. So the Worker holds itself to a daily budget, split between map grids and station records, and everything else stays in the browser.',
  },
  {
    title: 'Some APIs need a server, but only a thin one',
    body: 'FIRMS and AirNow need keys, and the Weather Service asks for a User-Agent that browsers won’t let a page set. A small Worker with keys in its secrets covers all three; it doesn’t try to proxy what the browser can reach itself.',
  },
  {
    title: 'Free terms change, so plan for a second source',
    body: 'RainViewer ended its free future radar and capped zoom in 2026. Because radar sat behind one adapter, US radar moved to NOAA NEXRAD and the HRRR model via the Iowa Environmental Mesonet without touching the map code.',
  },
  {
    title: '“No data” is not zero',
    body: 'Pollen data exists only for Europe. Outside it the page says pollen isn’t available rather than showing a reassuring zero. A failed source gets a visible “Couldn’t load …” notice, and the rest of the page carries on.',
  },
  {
    title: 'Charts are data too',
    body: 'Moving every chart from Recharts to uPlot cut about 80 kB (gzipped) from the pages that draw them. Each chart has a table view, so the numbers are there for screen readers and for anyone who wants them.',
  },
];
