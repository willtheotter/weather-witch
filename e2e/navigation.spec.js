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

test('install card appears when the browser offers it, and Not now keeps it away', async ({ page }) => {
  await open(page);
  const fire = () =>
    page.evaluate(() => {
      const e = new Event('beforeinstallprompt', { cancelable: true });
      e.prompt = () => {};
      e.userChoice = Promise.resolve({ outcome: 'dismissed' });
      window.dispatchEvent(e);
    });
  await fire();
  const card = page.getByRole('dialog', { name: 'Install Weather Witch' });
  // The card waits for the reader's first input; Playwright's evaluate already
  // counts as one, so it may show at once here. A key press covers both cases.
  await page.keyboard.press('Shift');
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Not now' }).click();
  await expect(card).toHaveCount(0);
  await fire();
  await page.waitForTimeout(500);
  await expect(card).toHaveCount(0);
});

test('alerts settings live under More → About, with quiet hours', async ({ page, context }) => {
  await context.grantPermissions(['notifications']);
  await open(page, 'tab=about');
  await expect(page.getByRole('heading', { name: 'Alerts on this device' })).toBeVisible();
  const quiet = page.getByRole('combobox', { name: /Quiet hours/ });
  await expect(quiet).toBeDisabled();
  await page.getByRole('button', { name: /Notify me about alerts/ }).click();
  await expect(quiet).toBeEnabled();
  await quiet.selectOption({ label: '10 PM to 7 AM' });
  await page.reload();
  await expect(page.getByRole('combobox', { name: /Quiet hours/ })).toHaveValue('22-7');
});
