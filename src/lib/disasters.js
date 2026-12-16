// Sorting NOAA Storm Events episodes into kinds of disaster, and summarizing
// them by kind and by decade for the Past page's Disaster history.

export const KINDS = {
  tornado: { label: 'Tornadoes', one: 'tornado', color: '#b26ad6' },
  hurricane: { label: 'Tropical storms', one: 'tropical storm', color: '#2bb3a6' },
  flood: { label: 'Floods', one: 'flood', color: '#4f8fd8' },
  fire: { label: 'Wildfires', one: 'wildfire', color: '#ff6a3d' },
  heat: { label: 'Heat waves', one: 'heat wave', color: '#e8743a' },
  winter: { label: 'Winter storms and cold', one: 'winter storm', color: '#9cc8f2' },
  drought: { label: 'Drought', one: 'drought', color: '#c9a26b' },
  storm: { label: 'Wind and hail', one: 'windstorm', color: '#e9c74b' },
  other: { label: 'Other storms', one: 'storm', color: '#a69fc4' },
};

// First match wins: an episode with a tornado and hail counts as a tornado.
const RULES = [
  ['tornado', /tornado|funnel|waterspout/i],
  ['hurricane', /hurricane|typhoon|tropical|storm surge/i],
  ['flood', /flood|debris flow/i],
  ['fire', /wildfire/i],
  ['heat', /heat/i],
  ['winter', /winter|blizzard|ice storm|snow|sleet|freez|frost|cold|wind chill/i],
  ['drought', /drought/i],
  ['storm', /thunderstorm|hail|lightning|high wind|strong wind|dust|marine/i],
];

export function kindOf(types) {
  const text = String(types ?? '');
  return RULES.find(([, re]) => re.test(text))?.[0] ?? 'other';
}

const yearOf = (e) => Number(String(e.start).slice(0, 4));
const severity = (e) => (e.deaths ?? 0) * 1e9 + (e.injuries ?? 0) * 1e6 + (e.damage ?? 0);

/** Episodes with their kind attached. */
export const withKinds = (episodes) => (episodes ?? []).map((e) => ({ ...e, kind: kindOf(e.types) }));

/**
 * Totals by kind, counts by decade, and the most severe episodes (deaths,
 * then injuries, then damage).
 */
export function summarizeEpisodes(episodes) {
  const list = withKinds(episodes).filter((e) => Number.isFinite(yearOf(e)));
  if (!list.length) return null;
  const byKind = {};
  const decades = new Map();
  for (const e of list) {
    const k = (byKind[e.kind] ??= { count: 0, deaths: 0, injuries: 0, damage: 0, worst: null });
    k.count += 1;
    k.deaths += e.deaths ?? 0;
    k.injuries += e.injuries ?? 0;
    k.damage += e.damage ?? 0;
    if (!k.worst || severity(e) > severity(k.worst)) k.worst = e;
    const decade = Math.floor(yearOf(e) / 10) * 10;
    const row = decades.get(decade) ?? { decade: `${decade}s` };
    row[e.kind] = (row[e.kind] ?? 0) + 1;
    decades.set(decade, row);
  }
  return {
    total: list.length,
    since: Math.min(...list.map(yearOf)),
    byKind,
    byDecade: [...decades.entries()].sort((a, b) => a[0] - b[0]).map(([, row]) => row),
    ranked: [...list].sort((a, b) => severity(b) - severity(a)),
  };
}

/** "$1.2 billion", "$34 million", "$560,000". */
export function money(usd) {
  if (!usd) return null;
  if (usd >= 1e9) return `$${(usd / 1e9).toFixed(usd >= 1e10 ? 0 : 1)} billion`;
  if (usd >= 1e6) return `$${(usd / 1e6).toFixed(usd >= 1e7 ? 0 : 1)} million`;
  return `$${Math.round(usd).toLocaleString()}`;
}

/** "3 deaths, 12 injuries, $4.5 million in damage" (only the parts that apply). */
export function impactText(e) {
  const parts = [];
  if (e.deaths) parts.push(`${e.deaths} ${e.deaths === 1 ? 'death' : 'deaths'}`);
  if (e.injuries) parts.push(`${e.injuries} ${e.injuries === 1 ? 'injury' : 'injuries'}`);
  if (e.damage) parts.push(`${money(e.damage)} in damage`);
  return parts.join(', ');
}
