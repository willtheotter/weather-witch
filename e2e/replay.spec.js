import { expect, test } from '@playwright/test';
import { open } from './helpers.js';

test('Past → Storm replay plays an event with charts in step', async ({ page }) => {
  // Archived radar tiles come straight from IEM; keep tests offline.
  await page.route('**/mesonet.agron.iastate.edu/**', (route) => route.fulfill({ status: 204, body: '' }));
  await open(page, "tab=past");
  await page.getByRole('button', { name: 'Storm replay', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Storm replay' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Palisades and Eaton fires/ })).toBeVisible();
  await expect(page.locator('.replay-chart')).toHaveCount(2);
  const slider = page.getByRole('slider', { name: 'Replay time' });
  await slider.fill('40');
  await expect(page.getByText(/\d+ fire detections? so far/)).toBeVisible();
  await expect(page.getByText(/^[1-9]\d* fire detections? so far/)).toBeVisible();
  await page.getByRole('button', { name: 'Tropical Storm Hilary' }).click();
  await expect(page.getByRole('heading', { name: /Tropical Storm Hilary/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Iowa Environmental Mesonet text archive/ })).toBeVisible();
});
