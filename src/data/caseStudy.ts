// The words around the API list: the APIs & Data page's intro and lessons,
// reused by the portfolio export. Plain data (see apiSources.ts for why).

export interface Lesson {
  title: string;
  body: string;
}

export const INTRO = [
  'Weather Witch is built entirely on free, public data: government science agencies, universities and a few open projects. This page lists every outside API it reads, what each one is for, how often we ask, and the terms we use it under.',
  'Some requests go straight from your browser to the source. The rest, including every forecast, go through a small Cloudflare Worker of ours: it holds the secret keys, sends the identifying User-Agent some services ask for, and caches answers so many readers share one request.',
];

/** How the pieces fit, as an ordered text version of the diagram. */
export const FLOW_STEPS = [
  'Your browser asks open APIs directly when they allow it and caching them centrally wouldn’t help much (USGS earthquakes, NASA EONET, NIFC fires, NOAA tides and river points). Each answer is cached in the page for a set time, and identical requests in flight are merged.',
  'Everything else goes to our Worker at api.weatherwitch.app: forecasts (Open-Meteo), anything that needs a key (NASA FIRMS, AirNow) or a User-Agent (National Weather Service), and anything that needs a lot of shaping (station records, water, wind). Keys live only in the Worker’s secrets.',
  'The Worker caches each answer at the edge, so readers served by the same Cloudflare data center share one upstream call per place, and it keeps a daily budget against Open-Meteo’s free limit.',
  'Large archives (NOAA storm events since 2011, hurricane tracks since 1950) are loaded into the Worker’s database ahead of time, so looking them up costs no outside call.',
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
    title: 'A shared cache beats a per-reader allowance',
    body: 'Open-Meteo allows 10,000 calls a day per IP. Sending forecasts through our Worker puts every reader on one allowance, but the edge cache means a thousand readers in one city cost about one call per Cloudflare data center every ten minutes, not a thousand. The Worker meters what it spends in its database and stops the expensive map grids (one call per grid point) at half the day’s allowance, so single forecasts keep room.',
  },
  {
    title: 'Some APIs need a server, but only a thin one',
    body: 'FIRMS and AirNow need keys, and the Weather Service asks for a User-Agent that browsers won’t let a page set. A small Worker with keys in its secrets covers all three. Sources it can’t improve on, like the earthquake feeds (static files on a CDN), stay in the browser.',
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
