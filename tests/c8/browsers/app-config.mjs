// The app's browser-test settings (tests/browsers.json in the app, or the file
// named by C8_BROWSERS_CONFIG), checked and filled with defaults. What each field
// means: docs/reference/browsers.md in concatn8-modules.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const STEP_KINDS = ['fill', 'click', 'press', 'see', 'goto'];

export function loadConfig(file = process.env.C8_BROWSERS_CONFIG || 'tests/browsers.json') {
  const path = resolve(file);
  let app;
  try {
    app = JSON.parse(readFileSync(path, 'utf8'));
  } catch (err) {
    throw new Error(`[c8 browsers] can't read ${path}: ${err.message}`);
  }
  const fail = (msg) => {
    throw new Error(`[c8 browsers] ${path}: ${msg}`);
  };
  if (!Array.isArray(app.pages) || !app.pages.length) fail('needs pages: [{ path, ready }]');
  for (const p of app.pages) {
    if (typeof p.path !== 'string' || typeof p.ready !== 'string') fail('every page needs path and ready (a CSS selector that appears once the page has started)');
    if ('offlineSteps' in p && typeof p.offlineSteps !== 'boolean') fail(`page ${p.path}: offlineSteps is true or false`);
    for (const s of p.steps || []) {
      if (!STEP_KINDS.some((k) => k in s)) fail(`step ${JSON.stringify(s)} needs one of ${STEP_KINDS.join(', ')}`);
    }
  }
  return {
    ...app,
    // Resolved here: Playwright starts the server from the config's folder.
    site: resolve(process.env.C8_SITE || app.site || 'site'),
    offline: app.offline !== false,
    install: app.install !== false,
    ignoreErrors: (app.ignoreErrors || []).map((r) => new RegExp(r)),
    known: app.known || {},
    pages: app.pages.map((p) => ({ steps: [], ...p })),
  };
}
