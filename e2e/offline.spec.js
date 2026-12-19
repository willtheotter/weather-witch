// Offline: the service worker serves the app shell, and the forecast saved on
// the device is shown with a note saying how old it is.
import { expect, test } from '@playwright/test';
import { LA } from './helpers.js';

test('the app shell opens offline once the service worker has it', async ({ page, context }) => {
  await page.goto(`/?${LA}&tab=now`);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // now controlled by the worker, which caches what this load uses
  await expect(page.getByRole('heading', { name: /Weather Witch/ }).first()).toBeVisible();
  await page.waitForTimeout(1500);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: /Weather Witch/ }).first()).toBeVisible();
  await context.setOffline(false);
});

test('a saved forecast is shown with “offline — showing the forecast from …”', async ({ browser }) => {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.goto(`/?${LA}&tab=now`);
  await expect(page.getByText(/Feels like/).first()).toBeVisible({ timeout: 20_000 }); // saved on the device

  // An hour passes (the saved copy is no longer fresh), then the network is gone.
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage).filter((k) => k.startsWith('ww-cache:'))) {
      const entry = JSON.parse(localStorage.getItem(key));
      localStorage.setItem(key, JSON.stringify({ ...entry, time: entry.time - 3600_000 }));
    }
  });
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'onLine', { get: () => false }));
  await page.route(/__mock\/fetch\?url=.*v1%2Fforecast/, (route) => route.abort('internetdisconnected'));
  await page.reload();
  await expect(page.getByRole('status').filter({ hasText: /You’re offline — showing the forecast from/ })).toBeVisible({ timeout: 30_000 });
  await context.close();
});
