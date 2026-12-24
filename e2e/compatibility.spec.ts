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

test('search and open a story at native viewport size', async ({ page, hasTouch }) => {
  await page.goto('/archive');
  const search = page.getByRole('searchbox', { name: /Search archive memories/i });
  if (hasTouch) await search.tap();
  await search.fill('train');
  await expect(page.getByRole('heading', { name: /Every Building Across All Districts/i })).toHaveCount(0);
  const story = page.getByRole('heading', { name: /The 6:40 train/i });
  if (hasTouch) await story.tap();
  else await story.click();
  await expect(page.getByRole('dialog').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test('enter the city with browser graphics defaults and reach List View', async ({ page, hasTouch }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  const enter = page.getByRole('button', { name: /Explore the city/i });
  if (hasTouch) await enter.tap();
  else await enter.click();
  const toggle = page.getByRole('button', { name: /Toggle accessible List View/i });
  const list = page.getByRole('heading', { name: /Every Building Across All Districts/i });
  await expect(toggle.or(list).first()).toBeVisible({ timeout: 20000 });
  if (!await list.isVisible()) {
    if (hasTouch) await toggle.tap();
    else await toggle.click();
  }
  await expect(list).toBeVisible();
  expect(errors).toEqual([]);
});
