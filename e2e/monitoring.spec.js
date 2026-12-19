// The dev-only budget banner appears when /api/health says Open-Meteo use is past 80%.
import { expect, test } from '@playwright/test';
import { open } from './helpers.js';

test('budget banner shows past 80% and stays away below it', async ({ page }) => {
  await page.route(/__mock\/fetch\?url=.*api%2Fhealth/, (route) =>
    route.fulfill({ json: { ok: true, counters: { openMeteo: { used: 8450, limit: 10000, percent: 84.5, warning: true } } } })
  );
  await open(page);
  await expect(page.getByRole('status').filter({ hasText: 'Open-Meteo budget at 84.5%' })).toBeVisible();

  await page.unroute(/__mock\/fetch\?url=.*api%2Fhealth/);
  await page.reload();
  await expect(page.locator('.mock-badge')).toBeVisible();
  await expect(page.getByText(/Open-Meteo budget at/)).toHaveCount(0);
});
