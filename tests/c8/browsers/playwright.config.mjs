// Playwright settings for the concatn8 browser tests. The app runs them from its
// repository root:
//
//   npx playwright test -c tests/c8/browsers/playwright.config.mjs
//
// C8_BROWSERS picks the browsers (comma-separated; default all of them), C8_SITE the
// folder to serve (default the config's site), C8_PORT the port (default 4173).

import { defineConfig, devices } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { loadConfig } from './app-config.mjs';

const app = loadConfig();
const port = Number(process.env.C8_PORT || 4173);
const here = (f) => fileURLToPath(new URL(f, import.meta.url));

// Each entry is one row of the results: what people use, and what drives it here.
export const BROWSERS = {
  chromium: { name: 'Chromium', use: { ...devices['Desktop Chrome'] } },
  chrome: { name: 'Chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
  edge: { name: 'Edge', use: { ...devices['Desktop Edge'], channel: 'msedge' } },
  firefox: { name: 'Firefox', use: { ...devices['Desktop Firefox'] } },
  webkit: { name: 'WebKit (Safari engine)', use: { ...devices['Desktop Safari'] } },
  android: { name: 'Chrome on an Android phone (emulated)', use: { ...devices['Pixel 7'] } },
  iphone: { name: 'Safari on an iPhone (WebKit, emulated)', use: { ...devices['iPhone 14'] } },
};

const picked = (process.env.C8_BROWSERS || Object.keys(BROWSERS).join(','))
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
for (const b of picked) if (!BROWSERS[b]) throw new Error(`[c8 browsers] unknown browser '${b}' (have: ${Object.keys(BROWSERS).join(', ')})`);

export default defineConfig({
  testDir: here('.'),
  testMatch: 'smoke.spec.mjs',
  // Screenshots and traces of failures, next to the results (not inside the copy).
  outputDir: resolve(process.env.C8_OUTPUT || 'browser-test-results'),
  timeout: 90_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [['list'], ['json', { outputFile: resolve(process.env.C8_RESULTS || 'browser-results.json') }]],
  use: { baseURL: `http://localhost:${port}/`, serviceWorkers: 'allow', trace: 'off' },
  webServer: {
    command: `node "${here('serve.mjs')}" "${app.site}" ${port}`,
    url: `http://localhost:${port}/${app.pages[0].path}`,
    reuseExistingServer: !process.env.CI,
    stdout: 'ignore',
  },
  projects: picked.map((id) => ({ name: id, use: BROWSERS[id].use, metadata: { label: BROWSERS[id].name } })),
});
