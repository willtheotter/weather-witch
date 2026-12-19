// Not a test: saves a screenshot of each map preset for the portfolio
// (npm run screenshots → portfolio/screenshots/presets/).
import { test } from '@playwright/test';
import { mapReady, open } from './helpers.js';

const PRESETS = ['storm', 'wind', 'fire', 'water', 'temperature'];

for (const preset of PRESETS) {
  test(`preset ${preset}`, async ({ page }) => {
    await open(page, `tab=maps&preset=${preset}`);
    await mapReady(page);
    await page.waitForTimeout(6000); // tiles and layers settle
    await page.screenshot({ path: `portfolio/screenshots/presets/${preset}.png` });
  });
}
