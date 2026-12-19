// The Temperature map reads the Worker's shared grid instead of spending its
// own Open-Meteo calls when a shared set covers the view.
import { expect, test } from '@playwright/test';
import { mapReady, open } from './helpers.js';

test('Temperature preset over Los Angeles uses the shared grid', async ({ page }) => {
  const asked = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.pathname === '/__mock/fetch') asked.push(decodeURIComponent(u.searchParams.get('url')));
  });
  await open(page, 'tab=maps&preset=temperature');
  await mapReady(page);
  await expect.poll(() => asked.some((u) => u.includes('/grids/temperature?set=socal-1')), { timeout: 20_000 }).toBe(true);
  await page.waitForTimeout(1500);
  // The map's own lattice request (sampled.js): hourly temperature, 2 days, GMT.
  const lattice = asked.filter((u) => u.includes('/v1/forecast') && u.includes('hourly=temperature_2m') && u.includes('forecast_days=2') && u.includes('timezone=GMT'));
  expect(lattice.map((u) => u.slice(0, 160))).toEqual([]);
});
