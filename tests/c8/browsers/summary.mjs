// Turns the browser tests' JSON results into the table the README uses:
//
//   node tests/c8/browsers/summary.mjs [browser-results.json]
//
// Prints Markdown, and appends it to $GITHUB_STEP_SUMMARY when that is set (the
// workflow run's summary page). ✅ passed; ⚠️ a known problem, or passed only on a
// retry; ❌ failed; – not checked in this browser.

import { readFileSync, appendFileSync } from 'node:fs';

const file = process.argv[2] || process.env.C8_RESULTS || 'browser-results.json';
const data = JSON.parse(readFileSync(file, 'utf8'));
const COLUMNS = { works: 'Opens and works', offline: 'Works offline', install: 'Install' };
const column = (title) => (title.startsWith('open ') || title.startsWith('use ') ? 'works' : title);

const labels = new Map((data.config?.projects || []).map((p) => [p.name, p.metadata?.label || p.name]));
const cells = new Map(); // project → column → [{ title, outcome, note }]
const add = (project, col, entry) => {
  if (!cells.has(project)) cells.set(project, {});
  (cells.get(project)[col] ||= []).push(entry);
};

function walk(suite) {
  for (const spec of suite.specs || []) {
    for (const t of spec.tests || []) {
      const known = t.annotations?.find((a) => a.type === 'known' || a.type === 'fail');
      const last = t.results?.[t.results.length - 1];
      let outcome;
      if (t.status === 'skipped') outcome = 'skipped';
      else if (t.status === 'unexpected') outcome = 'failed';
      else if (t.status === 'flaky') outcome = 'flaky';
      else if (t.expectedStatus === 'failed') outcome = 'known';
      else outcome = 'passed';
      // The first error the page logged, if that's what failed; else the first line.
      const lines = (last?.error?.message || '').replace(/\u001b\[[0-9;]*m/g, '').split('\n');
      const msg = (lines.find((l) => /"(console|uncaught): /.test(l)) || lines.find((l) => l.trim()) || '').trim().replace(/^\+\s*"|",?$/g, '');
      add(t.projectName, column(spec.title), { title: spec.title, outcome, note: known?.description || msg });
    }
  }
  for (const s of suite.suites || []) walk(s);
}
for (const s of data.suites || []) walk(s);

const mark = (entries = []) => {
  const run = entries.filter((e) => e.outcome !== 'skipped');
  if (!run.length) return '–';
  if (run.some((e) => e.outcome === 'failed')) return '❌';
  if (run.some((e) => e.outcome === 'known' || e.outcome === 'flaky')) return '⚠️';
  return '✅';
};

const date = new Date().toISOString().slice(0, 10);
const lines = [`### Browser tests, ${date}`, '', `| Browser | ${Object.values(COLUMNS).join(' | ')} |`, `| --- |${' :---: |'.repeat(3)}`];
const notes = [];
for (const [project, cols] of cells) {
  const label = labels.get(project) || project;
  lines.push(`| ${label} | ${Object.keys(COLUMNS).map((c) => mark(cols[c])).join(' | ')} |`);
  for (const entries of Object.values(cols)) {
    for (const e of entries) {
      if (e.outcome === 'failed') notes.push(`- ❌ ${label}, ${e.title}: ${e.note}`);
      if (e.outcome === 'known') notes.push(`- ⚠️ ${label}, ${e.title} (known): ${e.note}`);
      if (e.outcome === 'flaky') notes.push(`- ⚠️ ${label}, ${e.title}: passed only on a retry`);
    }
  }
}
if (notes.length) lines.push('', ...notes);
const out = lines.join('\n') + '\n';
process.stdout.write(out);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, out);
