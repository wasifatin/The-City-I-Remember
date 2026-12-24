import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.PLAYWRIGHT_PORT || 4173);
const isCi = Boolean(process.env.CI);

export default defineConfig({
  timeout: 90000,
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: isCi,
  retries: isCi ? 2 : 0,
  workers: 1,
  reporter: isCi ? 'github' : 'list',
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: 'on-first-retry',
  },
  projects: process.env.CROSS_BROWSER ? [
    { name: 'firefox', use: devices['Desktop Firefox'] },
    { name: 'webkit', use: devices['Desktop Safari'] },
    { name: 'iphone', use: devices['iPhone 13'] },
    { name: 'android', use: devices['Pixel 7'] },
    ...(!isCi && process.platform === 'win32' ? [{ name: 'android-edge', use: { ...devices['Pixel 7'], channel: 'msedge' } }] : []),
  ] : [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], ...(isCi ? {} : { channel: 'msedge' }) },
    },
  ],
  webServer: {
    command: `npm run preview -- --host 127.0.0.1 --port ${port} --strictPort --bypass-lock`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: !isCi,
    timeout: 30000,
  },
});
