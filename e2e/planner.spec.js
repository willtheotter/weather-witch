import { expect, test } from '@playwright/test';
import { open } from './helpers.js';

for (const tab of ['now', 'forecast']) {
  test(`Best time to… shows today and tomorrow on ${tab}`, async ({ page }) => {
    await open(page, `tab=${tab}`);
    const planner = page.getByRole('region', { name: 'Best time to' });
    await expect(planner).toBeVisible();
    await planner.getByRole('button', { name: 'Stargaze' }).click();
    await expect(planner.locator('dt')).toHaveText(['Tonight', 'Tomorrow night']);
    await planner.getByRole('button', { name: 'Hike' }).click();
    await expect(planner.locator('dt')).toHaveText(['Today', 'Tomorrow']);
    await expect(planner.locator('dd .planner-why').first()).not.toBeEmpty();
    if (tab === 'forecast') await expect(planner.getByRole('heading', { name: 'Best days this week' }).or(planner.getByText('No great window'))).toBeVisible();
  });
}

test("the Witch's Almanac card on Now", async ({ page }) => {
  await open(page, 'tab=now');
  const card = page.getByRole('region', { name: /The Witch’s Almanac/ });
  await expect(card).toBeVisible();
  await expect(card.getByText(/% lit/)).toBeVisible();
  await expect(card.getByText(/Golden hour/i)).toBeVisible();
  await expect(card.getByText(/than yesterday|same as yesterday/)).toBeVisible();
});
