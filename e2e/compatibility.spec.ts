import { expect, test } from '@playwright/test';

for (const width of [375, 768, 1366]) {
  test(`List View without WebGL at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
        value(this: HTMLCanvasElement, type: string, ...args: unknown[]) {
          if (type.includes('webgl')) return null;
          return Reflect.apply(original, this, [type, ...args]);
        },
      });
    });
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/');
    await page.getByRole('button', { name: /Explore the city/i }).click();
    await expect(page.getByRole('heading', { name: /Every Building Across All Districts/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Toggle accessible List View/i })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(errors).toEqual([]);
  });
}
