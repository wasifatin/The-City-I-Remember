import { expect, test } from '@playwright/test';

test('Normal and Realistic persist and can be changed from inside the city', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  const modes = page.getByRole('group', { name: '3D graphics mode' });
  const normal = modes.getByRole('button', { name: 'Normal' });
  const realistic = modes.getByRole('button', { name: 'Realistic' });
  await expect(page.getByRole('button', { name: /Explore the city/i })).toBeVisible();
  test.skip(!await modes.count(), '3D unavailable');
  await normal.click();
  await expect(normal).toHaveAttribute('aria-pressed', 'true');
  await realistic.click();
  await page.reload();
  await expect(realistic).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /Explore the city/i }).click();
  await page.getByRole('button', { name: '3D view and map settings' }).click();
  const settings = page.getByRole('dialog', { name: '3D view settings' });
  await expect(settings.getByRole('button', { name: 'Realistic' })).toHaveAttribute('aria-pressed', 'true');
  const cityNormal = settings.getByRole('button', { name: 'Normal' });
  await cityNormal.click();
  await expect(cityNormal).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(normal).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});
