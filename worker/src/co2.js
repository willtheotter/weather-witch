// Monthly atmospheric CO2 at Mauna Loa from NOAA's Global Monitoring Laboratory.
import { cacheKey, json } from './http.js';

const URL_MLO = 'https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_mm_mlo.txt';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Rows: year month decimal_date monthly_average deseasonalized ndays sdev unc */
export function parseCo2(text) {
  return text
    .split('\n')
    .filter((line) => line.trim() && !line.trim().startsWith('#'))
    .map((line) => line.trim().split(/\s+/))
    .map(([year, month, , average]) => ({ year: Number(year), month: Number(month), ppm: Number(average) }))
    .filter((r) => Number.isFinite(r.year) && Number.isFinite(r.ppm) && r.ppm > 0)
    .map((r) => ({ date: `${r.year}-${String(r.month).padStart(2, '0')}`, ppm: r.ppm, year: r.year, month: r.month }));
}

export async function handleCo2(request, env, ctx) {
  const key = cacheKey(request, 'co2');
  const hit = await caches.default.match(key);
  if (hit) return hit;
  const res = await fetch(URL_MLO);
  if (!res.ok) return json({ error: 'The CO2 record is unavailable' }, 502);
  const rows = parseCo2(await res.text());
  const latest = rows[rows.length - 1];
  const yearAgo = rows.find((r) => r.year === latest.year - 1 && r.month === latest.month) ?? null;
  const response = json(
    {
      latest: { ...latest, label: `${MONTHS[latest.month - 1]} ${latest.year}` },
      yearAgo,
      series: rows.map(({ date, ppm }) => ({ date, ppm })),
    },
    200,
    { 'Cache-Control': 'public, max-age=86400' }
  );
  ctx.waitUntil(caches.default.put(key, response.clone()));
  return response;
}
