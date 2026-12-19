import { expect, test } from '@playwright/test';

test('compare two places: now, next 24 hours and the week', async ({ page }) => {
  await page.goto('/compare?a=34.0522,-118.2437,Los+Angeles&b=39.7392,-104.9903,Denver');
  await expect(page.locator('.mock-badge')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Los Angeles and Denver');
  await expect(page.locator('.cmp-now')).toHaveCount(2);
  await expect(page.locator('.cmp-temp').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Next 24 hours' })).toBeVisible();
  await expect(page.locator('.cmp-table tbody tr')).toHaveCount(7);
  await page.getByRole('link', { name: 'Swap' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Denver and Los Angeles');
  await page.getByRole('link', { name: 'Show °C' }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get('units')).toBe('metric');
  await expect(page.locator('.cmp-temp').first()).toContainText('°C');
});

test('old links still open the app', async ({ page }) => {
  await page.goto('/?tab=now&name=Los+Angeles&lat=34.0522&lon=-118.2437');
  await expect(page.locator('.mock-badge')).toBeVisible();
  await expect(page.locator('.compare-page')).toHaveCount(0);
});
