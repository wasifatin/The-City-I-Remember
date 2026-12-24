import { test, expect } from '@playwright/test';

test('entrance and direct List View skip the 3D renderer', async ({ page }) => {
  const rendererRequests: string[] = [];
  page.on('request', request => {
    if (/\/(CityCanvas|three-core)-.*\.js/.test(request.url())) {
      rendererRequests.push(request.url());
    }
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Explore the city/i })).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
  const lightweight = page.getByRole('button', { name: 'Browse without 3D' });
  await (await lightweight.isVisible() ? lightweight : page.getByRole('button', { name: /Explore the city/i })).click();
  await expect(page.getByRole('heading', { name: /Every Building Across All Districts/i })).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
  expect(rendererRequests).toEqual([]);
});
