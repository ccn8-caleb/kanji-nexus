// Real Safari on macOS, through safaridriver (WebDriver), for the weekly run. Playwright's
// WebKit is close to Safari but not the same browser, so this checks the real one:
//
//   sudo safaridriver --enable && safaridriver -p 4444 &
//   node tests/c8/browsers/safari.mjs            (serves the site itself)
//
// For each page: it opens and starts (its ready selector appears) and its steps work;
// then the service worker takes control after a reload. WebDriver can't turn the
// network off or read the console, so offline and error checks stay with the
// Playwright run. Prints a Markdown row (and adds it to $GITHUB_STEP_SUMMARY); exits 1
// if anything failed.

import { spawn } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './app-config.mjs';

const app = loadConfig();
const port = Number(process.env.C8_PORT || 4173);
const driver = process.env.SAFARIDRIVER_URL || 'http://localhost:4444';
const base = `http://localhost:${port}/`;

const server = spawn(process.execPath, [fileURLToPath(new URL('serve.mjs', import.meta.url)), app.site, String(port)], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function wd(method, path, body) {
  const res = await fetch(driver + path, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok) throw new Error(`${method} ${path}: ${json.value?.message || res.status}`);
  return json.value;
}

let session;
const run = (script, ...args) => wd('POST', `/session/${session}/execute/sync`, { script, args });
const until = async (what, fn, timeout = 30_000) => {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await fn()) return;
    await sleep(250);
  }
  throw new Error(`timed out waiting for ${what}`);
};
const count = (sel) => run('return document.querySelectorAll(arguments[0]).length', sel);

async function step(s) {
  const timeout = s.timeout || 30_000;
  if ('goto' in s) await wd('POST', `/session/${session}/url`, { url: base + s.goto });
  else if ('fill' in s) {
    await until(s.fill, async () => (await count(s.fill)) > 0, timeout);
    await run("const e = document.querySelector(arguments[0]); e.focus(); e.value = arguments[1]; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true }));", s.fill, s.text ?? '');
  } else if ('click' in s) {
    await until(s.click, async () => (await count(s.click)) > 0, timeout);
    await run('document.querySelector(arguments[0]).click()', s.click);
  } else if ('press' in s) {
    await run("const e = document.querySelector(arguments[0]); for (const t of ['keydown', 'keyup']) e.dispatchEvent(new KeyboardEvent(t, { key: arguments[1], bubbles: true }));", s.press, s.key || 'Enter');
  } else if ('see' in s) {
    await until(`${s.see} (at least ${s.min || 1})`, async () => (await count(s.see)) >= (s.min || 1), timeout);
    if (s.text) await until(`"${s.text}" in ${s.see}`, () => run('return (document.querySelector(arguments[0])?.textContent || "").includes(arguments[1])', s.see, s.text), timeout);
  }
}

const results = [];
async function check(title, col, fn) {
  try {
    await fn();
    results.push({ title, col, ok: true });
  } catch (err) {
    results.push({ title, col, ok: false, note: err.message });
  }
}

try {
  await until('the site server', async () => (await fetch(base + app.pages[0].path).catch(() => null))?.ok);
  session = (await wd('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'safari' } } })).sessionId;
  for (const p of app.pages) {
    await check(`open ${p.path}`, 'works', async () => {
      await wd('POST', `/session/${session}/url`, { url: base + p.path });
      await until(p.ready, async () => (await count(p.ready)) > 0, p.readyTimeout || 30_000);
      for (const s of p.steps || []) if (s.only !== 'phone') await step(s);
    });
  }
  if (app.offline) {
    await check('service worker', 'offline', async () => {
      await wd('POST', `/session/${session}/url`, { url: base + app.pages[0].path });
      const ok = await wd('POST', `/session/${session}/execute/async`, {
        script: 'const done = arguments[arguments.length - 1]; navigator.serviceWorker.ready.then(() => done(true), () => done(false)); setTimeout(() => done(false), 30000);',
        args: [],
      });
      if (!ok) throw new Error('no service worker became active');
      await wd('POST', `/session/${session}/refresh`, {});
      await until('the service worker to control the page', () => run('return !!navigator.serviceWorker.controller'));
    });
  }
} catch (err) {
  results.push({ title: 'session', col: 'works', ok: false, note: err.message });
} finally {
  if (session) await wd('DELETE', `/session/${session}`).catch(() => {});
  server.kill();
}

const mark = (col) => {
  const rs = results.filter((r) => r.col === col);
  return !rs.length ? '–' : rs.every((r) => r.ok) ? '✅' : '❌';
};
const lines = [
  `### Safari (macOS, real browser), ${new Date().toISOString().slice(0, 10)}`,
  '',
  '| Browser | Opens and works | Service worker | Install |',
  '| --- | :---: | :---: | :---: |',
  `| Safari, macOS | ${mark('works')} | ${mark('offline')} | – |`,
  ...results.filter((r) => !r.ok).map((r) => `- ❌ ${r.title}: ${r.note}`),
  '',
];
process.stdout.write(lines.join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n'));
process.exit(results.every((r) => r.ok) ? 0 : 1);
