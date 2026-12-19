import { expect, test } from '@playwright/test';
import { open } from './helpers.js';

test('Spanish through ?lang=es, kept on the device, switchable back', async ({ page, isMobile }) => {
  await open(page, 'tab=now&lang=es');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.getByRole('heading', { name: 'La lectura de la bruja' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Mejor momento para…' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /El almanaque de la bruja/ })).toBeVisible();
  await expect(page.getByRole('searchbox', { name: 'Buscar una ciudad' })).toBeVisible();
  // The link keeps the language as the app rewrites the address.
  await expect.poll(() => new URL(page.url()).searchParams.get('lang')).toBe('es');

  // Saved on the device: a link without ?lang still opens in Spanish.
  await open(page, 'tab=now');
  await expect(page.getByRole('heading', { name: 'Hoy de un vistazo' })).toBeVisible();

  // The header has the switch on wider screens; phones use More → About.
  if (isMobile) {
    await expect(page.locator('.masthead-controls .lang-switch')).toBeHidden();
    await open(page, 'tab=about');
  }
  await page.getByRole('button', { name: 'English' }).first().click();
  if (isMobile) await open(page, 'tab=now');
  await expect(page.getByRole('heading', { name: 'Today at a glance' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});
