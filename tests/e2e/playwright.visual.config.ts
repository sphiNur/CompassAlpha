/**
 * The visual tests of the new interface (roadmap P2-04): screenshots of
 * its component preview compared with the baselines in visual/baseline/,
 * and the tap area of every control measured.
 *
 * Run with `pnpm test:visual` (scripts/visual-tests.ts), which starts
 * this inside the Playwright image of the same version: a screenshot
 * depends on the browser build and the fonts of the machine, so the
 * baselines are made and compared in one fixed image, here and in CI.
 * Run on a developer's own browser the comparisons would fail.
 *
 * There is no API and no database: the preview shows made-up data and
 * needs no sign-in. VISUAL_DIST is the built web app to serve.
 */
import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.VISUAL_PORT ?? 5391);
const DIST = process.env.VISUAL_DIST;
if (!DIST) throw new Error('VISUAL_DIST is not set: run `pnpm test:visual`');

export default defineConfig({
  testDir: './visual',
  testMatch: /\.visual\.ts$/,
  outputDir: './test-results/visual',
  snapshotPathTemplate: './visual/baseline/{arg}{ext}',
  workers: 2,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 60_000,
  reporter: [['list']],
  expect: {
    timeout: 10_000,
    // One image, one browser build: a difference is a change. The margin
    // is for the last bit of a blended edge, not for a moved pixel.
    toHaveScreenshot: { maxDiffPixelRatio: 0.001, animations: 'disabled', caret: 'hide' },
  },
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    browserName: 'chromium',
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    locale: 'en-US',
    timezoneId: 'Asia/Tashkent',
    serviceWorkers: 'block',
    trace: 'off',
  },
  webServer: {
    command: `node visual/serve.mjs "${DIST}" ${PORT}`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
