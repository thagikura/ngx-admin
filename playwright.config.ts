import { defineConfig, devices } from '@playwright/test';

/**
 * Golden-path e2e smoke tests for the Angular 14 baseline.
 *
 * The agent must be able to run these tests after each upgrade step to verify that
 * route loading, the Nebular theme, and each high-risk integration surface still work
 * without human supervision.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4200',
    trace: 'on-first-retry',
    // The environment's `google-chrome` shim points at the live browser CDP and
    // cannot be launched by Playwright, so point directly at a real Chromium binary.
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROME_BIN
        ?? '/opt/.devin/chrome/chrome/linux-133.0.6943.126/chrome-linux64/chrome',
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'npm start -- --port 4200 --host 0.0.0.0',
    url: 'http://localhost:4200/',
    timeout: 120 * 1000,
    reuseExistingServer: !process.env.CI,
    env: {
      PLAYWRIGHT_TESTS: '1',
      NODE_OPTIONS: '--max-old-space-size=8192',
    },
  },
});
