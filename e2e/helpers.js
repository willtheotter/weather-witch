// Shared setup for the end-to-end tests.
import { expect } from '@playwright/test';

export const LA = 'name=Los+Angeles&admin1=California&country=United+States&cc=US&lat=34.0522&lon=-118.2437&units=imperial';

/** Opens `query` (e.g. `tab=maps`) for Los Angeles, with mock data, and waits for the app. */
export async function open(page, query = 'tab=now') {
  await page.goto(`/?${LA}&${query}`);
  await expect(page.getByText('MOCK DATA')).toBeVisible();
  await expect(page.locator('#root')).not.toBeEmpty();
}

/** Waits until the map has drawn (MapLibre's canvas exists and the skeleton is gone). */
export async function mapReady(page) {
  await expect(page.locator('.maplibregl-canvas').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.map-skeleton')).toHaveCount(0);
}
