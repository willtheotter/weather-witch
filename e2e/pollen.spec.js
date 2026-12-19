import { expect, test } from '@playwright/test';

// The recording is real spring data (Paris, April 2026, birch season), so the
// card's "available" path is exercised, not just "unavailable".
test('pollen card shows real readings where CAMS covers the place', async ({ page }) => {
  await page.goto('/?name=Paris&country=France&cc=FR&lat=48.8566&lon=2.3522&units=metric&tab=earth');
  await expect(page.locator('.mock-badge')).toBeVisible();
  await page.getByRole('button', { name: /Air/ }).first().click();
  const card = page.getByRole('heading', { name: 'Pollen' }).locator('xpath=..');
  await expect(card.getByText(/birch/i)).toBeVisible();
  await expect(card.getByText(/High/)).toBeVisible();
});

test('drought card charts the county history', async ({ page }) => {
  await page.goto('/?name=Los+Angeles&admin1=California&country=United+States&cc=US&lat=34.0522&lon=-118.2437&units=imperial&tab=maps&layers=drought');
  await expect(page.locator('.mock-badge')).toBeVisible();
  const deck = page.locator('.data-deck');
  await expect(deck.getByText(/of the county is in drought/)).toBeVisible({ timeout: 30_000 });
  await expect(deck.getByText(/Extreme drought peaked at \d+% on /)).toBeVisible();
  await expect(deck.locator('canvas').first()).toBeVisible();
});
