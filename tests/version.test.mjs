// The version label shown in the Data panel and the ⋯ sheet (site/js/core/version.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APP_VERSION, versionLabel } from '../site/js/core/version.js';

test('a local copy reads as a dev build of the current version', () => {
  assert.equal(versionLabel(), `v${APP_VERSION} · dev build`);
});

test('CHANGELOG.md has an entry for the current version', () => {
  const log = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8');
  assert.match(log, new RegExp(`^## \\[${APP_VERSION.replace(/\./g, '\\.')}\\] — \\d{4}-\\d{2}-\\d{2} — `, 'm'));
});
