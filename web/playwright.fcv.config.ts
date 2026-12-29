import { defineConfig, devices } from '@playwright/test';

/*
 * FCV-0 reference runs: the same gestures on FirstChartView and Omnix (tests/fcv-reference).
 * Omnix's dev server is started here; FirstChartView is started from FCV_REFERENCE_DIR (its checkout), or is
 * already running at FCV_REFERENCE_URL (default http://127.0.0.1:3417).
 */

const webPort = process.env.OMNIX_E2E22_WEB_PORT || '5173';
const fcvUrl = process.env.FCV_REFERENCE_URL ?? 'http://127.0.0.1:3417';
const fcvDir = process.env.FCV_REFERENCE_DIR;

export default defineConfig({
  testDir: './tests/fcv-reference',
  // Playwright empties its own output folder each run; the report lives beside it in test-results/fcv-reference.
  outputDir: './test-results/fcv-playwright',
  timeout: 90_000,
  workers: 1,
  fullyParallel: false,
  reporter: [['list']],
  use: { trace: 'off' },
  webServer: [
    {
      command: `npm run dev -- --host 127.0.0.1 --port ${webPort}`,
      url: `http://127.0.0.1:${webPort}`,
      reuseExistingServer: true,
    },
    ...(fcvDir
      ? [{
        command: `npx next dev --hostname 127.0.0.1 --port ${new URL(fcvUrl).port}`,
        cwd: fcvDir,
        url: `${fcvUrl}/chart`,
        reuseExistingServer: true,
        timeout: 120_000,
      }]
      : []),
  ],
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1512, height: 827 } } }],
});
