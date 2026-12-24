import { test, expect } from '@playwright/test';

test('measure city rendering after Explore', async ({ page }) => {
  const native = process.env.NATIVE_PROFILE === '1';
  await page.addInitScript((useNative) => {
    if (!useNative) Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 });
    const gaps: number[] = [];
    Object.assign(window, { gaps });
    let last = performance.now();
    function sample(now: number) {
      gaps.push(now - last);
      last = now;
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  }, native);
  await page.goto('/');
  await page.getByRole('button', { name: /Explore the city/i }).click();
  await page.waitForFunction(() => Boolean(window.__cityPerfTelemetry || document.querySelector('#list-view-heading')));
  test.skip(!await page.evaluate(() => Boolean(window.__cityPerfTelemetry)), 'WebGL unavailable');
  // Sample a fixed interval including late scenery and actors.
  await page.waitForTimeout(10000);
  const result = await page.evaluate(() => {
    const { gaps } = window as unknown as Window & { gaps: number[] };
    return { ...window.__cityPerfTelemetry!(), maxGapMs: Math.round(Math.max(...gaps)),
      frames: gaps.length, requests: performance.getEntriesByType('resource').length };
  });
  console.log(result);
  const toggle = page.getByRole('button', { name: /Toggle accessible List View/i });
  await toggle.click();
  await expect(page.getByRole('heading', { name: /Every Building Across All Districts/i })).toBeVisible();
  expect(result.triangles).toBeGreaterThan(0);
  if (!native) {
    expect(result.profile).toBe('fallback');
    expect(result.drawCalls).toBeLessThan(1500);
    expect(result.triangles).toBeLessThan(650000);
  }
});
