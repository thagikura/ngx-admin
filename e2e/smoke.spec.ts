import { test, expect } from '@playwright/test';

/**
 * Golden-path routes. If any route fails to render without console errors,
 * the migration step has introduced a regression.
 */
const ROUTES = [
  { path: '/auth/login', name: 'login' },
  { path: '/pages/dashboard', name: 'dashboard' },
  { path: '/pages/iot-dashboard', name: 'iot-dashboard' },
  { path: '/pages/charts', name: 'charts' },
  { path: '/pages/tables', name: 'tables' },
  { path: '/pages/editors', name: 'editors' },
  { path: '/pages/maps', name: 'maps' },
  { path: '/pages/forms', name: 'forms' },
  { path: '/pages/ui-features', name: 'ui-features' },
];

ROUTES.forEach(({ path, name }) => {
  test(`page ${name} loads without JS errors`, async ({ page }) => {
    const errors: string[] = [];
    const ignorePatterns = [
      // Google Maps cannot load without a configured API key in the e2e harness.
      /maps\.google/,
      /Google Maps API error/,
      // Leaflet tries to load static tiles once the map container is visible.
      /tile\.openstreetmap\.org/,
    ];

    page.on('pageerror', err => errors.push(err.message));
    page.on('console', msg => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (!ignorePatterns.some(p => p.test(text))) {
          errors.push(text);
        }
      }
    });

    await page.goto(path);
    await expect(page.locator('body')).toBeVisible();
    // Wait for Nebular layout + lazy chunks to settle.
    await page.waitForTimeout(1000);

    expect(errors, `JS errors on ${name}`).toHaveLength(0);
  });
});
