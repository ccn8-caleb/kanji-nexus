// The concatn8 browser smoke tests. For every browser in playwright.config.mjs:
//
//   open <page>     the page loads, starts (its ready selector appears) and throws no
//                   errors;
//   use <page>      the page's steps (type, click, see a result) work;
//   offline         after one visit, every page opens again with the network off,
//                   from the service worker's cache, and its steps still work (they
//                   run once online first, as a person would use the app once; a
//                   page with "offlineSteps": false only has to open);
//   install         the manifest and service worker meet the install rules
//                   (Chromium-based browsers only: Firefox and Safari don't use them).
//
// What to test comes from the app's tests/browsers.json (app-config.mjs). A known
// problem in one browser is listed under "known" and reported as such, never hidden.

import { test, expect } from '@playwright/test';
import { loadConfig } from './app-config.mjs';

const app = loadConfig();
const INSTALLABLE = new Set(['chromium', 'chrome', 'edge', 'android']);
const isPhone = (info) => !!info.project.use.isMobile;
const offlineSteps = (p) => p.steps.length > 0 && p.offlineSteps !== false;

// Uncaught errors and console errors, minus the app's ignore list. Requests to other
// sites (the hosted app picker, Google) that fail are left out: they aren't the app's
// files and the test runner's network may not reach them. Offline, every failed
// request is expected and left out.
function watchErrors(page, { offline = false } = {}) {
  const errors = [];
  const keep = (text) => !app.ignoreErrors.some((r) => r.test(text));
  const elsewhere = (url) => {
    try {
      return new URL(url).origin !== new URL(page.url()).origin;
    } catch {
      return false;
    }
  };
  // How each engine words a request that failed: Chromium, Firefox, WebKit.
  // "ServiceWorker intercepted the request…" is Firefox's message when a page is left
  // while its worker is still loading a file through the service worker (the load is
  // cancelled): found on Avalon 2026-12-01, where Breakdown itself works offline. The
  // offline steps below are what check that a page's main feature works offline.
  const NET = /Failed to load resource|ERR_INTERNET_DISCONNECTED|ERR_TUNNEL|Failed to fetch|NetworkError|network|Load failed|XMLHttpRequest cannot load|access control checks|ServiceWorker intercepted the request/i;
  page.on('pageerror', (err) => {
    // Offline, a fetch the app makes for something it hasn't cached yet (a large
    // dictionary loaded on first use) rejects; that's expected there.
    if (offline && NET.test(String(err))) return;
    if (keep(String(err))) errors.push(`uncaught: ${err.message}`);
  });
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    const failedLoad = NET.test(text);
    if (failedLoad && (offline || elsewhere(msg.location()?.url || ''))) return;
    if (keep(text)) errors.push(`console: ${text}${msg.location()?.url ? ` (${msg.location().url})` : ''}`);
  });
  return errors;
}

// A known problem for this browser and check, from tests/browsers.json:
//   "known": { "firefox": { "offline": "why" } }
function markKnown(info, check) {
  const why = app.known[info.project.name]?.[check];
  if (why) {
    info.annotations.push({ type: 'known', description: why });
    test.fail(true, why);
  }
}

async function ready(page, p) {
  await page.locator(p.ready).first().waitFor({ state: 'attached', timeout: p.readyTimeout || 30_000 });
}

async function runSteps(page, p, info) {
  for (const s of p.steps) {
    if (s.only === 'phone' && !isPhone(info)) continue;
    if (s.only === 'desktop' && isPhone(info)) continue;
    const timeout = s.timeout || 30_000;
    if ('goto' in s) await page.goto(s.goto);
    else if ('fill' in s) await page.locator(s.fill).first().fill(s.text ?? '', { timeout });
    else if ('click' in s) await page.locator(s.click).first().click({ timeout });
    else if ('press' in s) await page.locator(s.press).first().press(s.key || 'Enter', { timeout });
    else if ('see' in s) {
      const loc = page.locator(s.see);
      await loc.nth((s.min || 1) - 1).waitFor({ state: 'attached', timeout });
      if (s.text) await expect(loc.first()).toContainText(s.text, { timeout });
    }
  }
}

for (const p of app.pages) {
  test(`open ${p.path}`, async ({ page }, info) => {
    markKnown(info, 'open');
    const errors = watchErrors(page);
    await page.goto(p.path);
    await ready(page, p);
    await page.waitForLoadState('load');
    expect(errors, 'errors on the page').toEqual([]);
  });

  if (p.steps.length) {
    test(`use ${p.path}`, async ({ page }, info) => {
      markKnown(info, 'use');
      const errors = watchErrors(page);
      await page.goto(p.path);
      await ready(page, p);
      await runSteps(page, p, info);
      expect(errors, 'errors on the page').toEqual([]);
    });
  }
}

if (app.offline) {
  test('offline', async ({ page, context }, info) => {
    markKnown(info, 'offline');
    const first = app.pages[0];
    await page.goto(first.path);
    await ready(page, first);
    // ready resolves once the worker is active, which is after its install (and the
    // precache of every file) has finished.
    const active = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return 'no service worker support';
      const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 30_000))]);
      return reg ? 'ok' : 'no service worker became active within 30 s';
    });
    expect(active).toBe('ok');
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { message: 'the service worker controls the page' }).toBe(true);
    // Use the app once online: each page with offline steps runs them, so anything
    // fetched on first use (a tokenizer dictionary) is cached as it would be for a
    // person. An unstamped site (precache: false) caches pages as they're visited, so
    // it visits every page; a stamped one must open offline after that single visit.
    for (const p of app.pages) {
      if (app.precache !== false && !offlineSteps(p)) continue;
      await page.goto(p.path);
      await ready(page, p);
      if (offlineSteps(p)) await runSteps(page, p, info);
    }

    // Start the offline pass from the same app state as the online one (a language
    // toggle or a started drill would otherwise be undone or hidden); the service
    // worker's cache stays.
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await context.setOffline(true);
    const errors = watchErrors(page, { offline: true });
    for (const p of app.pages) {
      await page.goto(p.path);
      await ready(page, p);
      if (offlineSteps(p)) await runSteps(page, p, info);
    }
    expect(errors, 'errors while offline').toEqual([]);
  });
}

if (app.install) {
  test('install', async ({ page, request }, info) => {
    test.skip(!INSTALLABLE.has(info.project.name), 'only Chromium-based browsers install from the manifest');
    markKnown(info, 'install');
    const first = app.pages[0];
    await page.goto(first.path);
    await ready(page, first);
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(href, 'the page links a manifest').toBeTruthy();
    const url = new URL(href, page.url()).href;
    const res = await request.get(url);
    expect(res.ok(), `${url} loads`).toBe(true);
    const m = await res.json();
    expect(m.name || m.short_name, 'manifest name').toBeTruthy();
    expect(['standalone', 'fullscreen', 'minimal-ui'], 'manifest display').toContain(m.display);
    expect(m.start_url, 'manifest start_url').toBeTruthy();
    const sizes = new Set((m.icons || []).flatMap((i) => String(i.sizes || '').split(/\s+/)));
    expect([...sizes], 'a 192 px icon').toContain('192x192');
    expect([...sizes], 'a 512 px icon').toContain('512x512');
    for (const icon of m.icons) {
      const ir = await request.get(new URL(icon.src, url).href);
      expect(ir.ok(), `icon ${icon.src} loads`).toBe(true);
    }
    // Chrome installs without a service worker too, so only an app that has one
    // (offline isn't false) needs it active.
    if (app.offline) {
      const sw = await page.evaluate(async () => {
        const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 30_000))]);
        return !!reg;
      });
      expect(sw, 'a service worker is active').toBe(true);
    }
  });
}
