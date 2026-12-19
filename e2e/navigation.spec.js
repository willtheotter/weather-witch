// Navigation: the skip link and, on phones, the bottom bar.
import { expect, test } from '@playwright/test';
import { open } from './helpers.js';

test('skip link is the first stop and moves focus to the main content', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keyboard navigation');
  await open(page);
  await page.keyboard.press('Tab');
  const skip = page.locator('.skip-link');
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
});

test('phone bottom bar switches pages and opens More', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'the bottom bar is for phones');
  await open(page);
  const bar = page.getByRole('navigation', { name: 'Pages', exact: true });
  await expect(bar).toBeVisible();
  await bar.getByRole('button', { name: /Future/ }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get('tab')).toBe('forecast');
  await expect(bar.getByRole('button', { name: /Future/ })).toHaveAttribute('aria-current', 'page');

  const more = bar.getByRole('button', { name: /More/ });
  await more.click();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  // Maps sits on the bar; the rest are behind More.
  await bar.getByRole('button', { name: 'Disasters' }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get('tab')).toBe('hazards');
  await expect(more).toHaveAttribute('aria-current', 'page');
  await bar.getByRole('button', { name: /Maps/ }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get('tab')).toBe('maps');
});

test('the bottom bar stays off on desktop', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop layout');
  await open(page);
  await expect(page.getByRole('navigation', { name: 'Pages', exact: true })).toBeHidden();
});
