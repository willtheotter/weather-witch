// Maps page: full screen, presets, the control panel and shareable links.
import { expect, test } from '@playwright/test';
import { mapReady, open } from './helpers.js';

const PRESETS = [
  ['Storm', 'storm'],
  ['Wind & Fronts', 'wind'],
  ['Fire & Air', 'fire'],
  ['Water', 'water'],
  ['Temperature', 'temperature'],
];

const param = (page, key) => new URL(page.url()).searchParams.get(key);
const stage = (page) => page.locator('.map-stage');

/** On phones the panel is a sheet: open it so its controls can be used. */
async function showPanel(page) {
  const toggle = page.getByRole('button', { name: 'Layers and details panel' });
  if ((await toggle.count()) && (await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
  await expect(page.getByRole('group', { name: 'Map presets' })).toBeVisible();
}

test.describe('full screen', () => {
  test('enters and exits, and keeps fs=1 in the link while on', async ({ page }) => {
    await open(page, 'tab=maps&preset=storm');
    await mapReady(page);
    await page.getByRole('button', { name: 'Full screen', exact: true }).click();
    await expect(stage(page)).toHaveClass(/is-fullscreen/);
    await expect.poll(() => param(page, 'fs')).toBe('1');
    await page.getByRole('button', { name: 'Exit full screen' }).click();
    await expect(stage(page)).not.toHaveClass(/is-fullscreen/);
    await expect.poll(() => param(page, 'fs')).toBeNull();
    // Focus goes back to the button that opened it.
    await expect(page.getByRole('button', { name: 'Full screen', exact: true })).toBeFocused();
  });

  test('falls back to an overlay where the Fullscreen API is missing (iPhone), and Esc leaves', async ({ page }) => {
    await page.addInitScript(() => {
      delete Element.prototype.requestFullscreen;
      delete Element.prototype.webkitRequestFullscreen;
      Object.defineProperty(document, 'fullscreenEnabled', { value: false });
    });
    await open(page, 'tab=maps&preset=storm');
    await mapReady(page);
    await page.getByRole('button', { name: 'Full screen', exact: true }).click();
    await expect(stage(page)).toHaveClass(/is-overlay/);
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden');
    await page.keyboard.press('Escape');
    await expect(stage(page)).not.toHaveClass(/is-fullscreen/);
  });
});

test.describe('presets', () => {
  for (const [label, id] of PRESETS) {
    test(`${label} turns on its layers and goes in the link`, async ({ page }) => {
      await open(page, 'tab=maps');
      await mapReady(page);
      await showPanel(page);
      const button = page.getByRole('group', { name: 'Map presets' }).getByRole('button', { name: label, exact: true });
      await button.click();
      await expect(button).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(() => param(page, 'preset')).toBe(id);
      expect(param(page, 'layers') ?? param(page, 'map')).toBeTruthy();
    });
  }
});

test.describe('control panel', () => {
  test('a layer toggles on and off, with an opacity slider while on', async ({ page }) => {
    await open(page, 'tab=maps&preset=storm');
    await mapReady(page);
    await showPanel(page);
    // Layer switches are toggle buttons (aria-pressed).
    const clouds = page.getByRole('button', { name: 'Clouds', exact: true });
    await clouds.click();
    await expect(clouds).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => param(page, 'layers') ?? '').toContain('clouds');
    const fade = page.getByRole('slider', { name: 'Clouds opacity' });
    await expect(fade).toBeVisible();
    await fade.focus();
    await page.keyboard.press('Home');
    await expect(fade).toHaveAttribute('aria-valuetext', /%$/);
    const low = await fade.getAttribute('aria-valuetext');
    await page.keyboard.press('End');
    await expect(fade).not.toHaveAttribute('aria-valuetext', low);
    await clouds.click();
    await expect(clouds).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(() => param(page, 'layers') ?? '').not.toContain('clouds');
    await expect(page.getByRole('slider', { name: 'Clouds opacity' })).toHaveCount(0);
  });

  test('Refresh reloads the layers and says when', async ({ page }) => {
    await open(page, 'tab=maps&preset=storm');
    await mapReady(page);
    await showPanel(page);
    await page.getByRole('button', { name: 'Refresh' }).click();
    await expect(page.getByText(/Updated just now/)).toBeVisible();
  });
});

test.describe('shared links', () => {
  test('restore preset, layers, point, time and full screen', async ({ page }) => {
    await open(page, 'tab=maps&preset=temperature');
    await mapReady(page);
    // Move the time slider one frame, so the link carries t.
    const slider = page.getByRole('slider', { name: /time$/ });
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => param(page, 't')).toMatch(/^\d+$/);
    const t = param(page, 't');

    const link = new URL(page.url());
    link.searchParams.set('pt', '34.1~-118.3');
    link.searchParams.set('fs', '1');
    await page.goto(link.pathname + link.search);
    await mapReady(page);

    await expect(stage(page)).toHaveClass(/is-fullscreen/);
    await expect.poll(() => param(page, 'preset')).toBe('temperature');
    await expect.poll(() => param(page, 't')).toBe(t);
    await expect.poll(() => param(page, 'pt')).toBe('34.100~-118.300');
    expect(param(page, 'layers') ?? '').toContain('temperature');
    await showPanel(page);
    await expect(page.getByRole('button', { name: 'Temperature', exact: true }).last()).toHaveAttribute('aria-pressed', 'true');
  });

  test('old links (?tab=fire, map= only) still open somewhere sensible', async ({ page }) => {
    await open(page, 'tab=fire');
    await expect.poll(() => param(page, 'tab')).toBe('hazards');
    await open(page, 'tab=maps&map=rain~standard~34.052~-118.244~6');
    await mapReady(page);
    await showPanel(page);
    await expect(page.locator('.layer-toggle', { hasText: /^Rain$/ })).toHaveAttribute('aria-pressed', 'true');
  });
});
