// What Google Drive sync carries besides the maps (site/js/core/drill-sync.js): the
// choices on this device, and merges of the day log, saved decks and drill settings that
// can't lose data.
import './dom-stub.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SYNC_OPTIONS_KEY, SYNC_DEFAULTS, cleanSyncOptions, loadSyncOptions, saveSyncOptions, mergeDays, mergeDecks, mergeSettings, drillText, mergeDrillData,
} from '../site/js/core/drill-sync.js';
import { DEFAULT_FILTERS } from '../site/js/core/decks.js';
import { DRILL_DEFAULTS } from '../site/js/core/srs.js';
import { MAX_DAYS } from '../site/js/core/progress.js';

const deck = (id, updatedAt, name = id.toUpperCase()) => ({ id, name, filters: { ...DEFAULT_FILTERS }, updatedAt });

test('the choices: progress on, decks and settings off, kept on this device', () => {
  localStorage.removeItem(SYNC_OPTIONS_KEY);
  assert.deepEqual(loadSyncOptions(), { progress: true, decks: false, settings: false });
  assert.deepEqual(cleanSyncOptions({ progress: 'yes', decks: true, other: true }), { ...SYNC_DEFAULTS, decks: true });
  assert.deepEqual(saveSyncOptions({ decks: true }), { progress: true, decks: true, settings: false });
  assert.deepEqual(saveSyncOptions({ progress: false }), { progress: false, decks: true, settings: false });
  assert.deepEqual(loadSyncOptions(), { progress: false, decks: true, settings: false });
  localStorage.setItem(SYNC_OPTIONS_KEY, '{broken');
  assert.deepEqual(loadSyncOptions(), SYNC_DEFAULTS);
  localStorage.removeItem(SYNC_OPTIONS_KEY);
});

test('day logs merge as a union of days, the latest kept', () => {
  assert.deepEqual(mergeDays([3, 1, 5], [5, 2, 'x']), [1, 2, 3, 5]);
  assert.deepEqual(mergeDays(null, undefined), []);
  const long = Array.from({ length: MAX_DAYS }, (_, i) => i);
  assert.deepEqual(mergeDays(long, [MAX_DAYS]).slice(0, 2), [1, 2]);
});

test('saved decks merge by id: the later save wins and a removal only beats older saves', () => {
  // The same deck edited on both: the later save wins, in this device's place.
  const m = mergeDecks({ decks: [deck('a', 10), deck('b', 50, 'Mine')] }, { decks: [deck('b', 60, 'Theirs'), deck('c', 5)] });
  assert.deepEqual(m.decks.map((d) => [d.id, d.name]), [['a', 'A'], ['b', 'Theirs'], ['c', 'C']]);
  // A tie keeps this device's copy.
  assert.equal(mergeDecks({ decks: [deck('a', 9, 'Here')] }, { decks: [deck('a', 9, 'There')] }).decks[0].name, 'Here');
  // Removed on the other device after the last save here: gone, and remembered.
  const gone = mergeDecks({ decks: [deck('a', 10), deck('b', 10)] }, { decks: [deck('a', 10)], removed: { b: 20 } });
  assert.deepEqual(gone.decks.map((d) => d.id), ['a']);
  assert.deepEqual(gone.removed, { b: 20 });
  // Saved again after the removal: kept, and the removal forgotten.
  const back = mergeDecks({ decks: [deck('b', 30)] }, { decks: [], removed: { b: 20 } });
  assert.deepEqual(back.decks.map((d) => d.id), ['b']);
  assert.deepEqual(back.removed, {});
  // Decks saved before 0.8.1 (no time) lose to any removal; removals from both sides add up.
  const old = mergeDecks({ decks: [deck('x', 0)], removed: { y: 4 } }, { decks: [deck('y', 0)], removed: { x: 3, y: 2 } });
  assert.deepEqual(old, { decks: [], removed: { y: 4, x: 3 } });
  // Two decks with the same name both stay: nothing is dropped by name.
  assert.equal(mergeDecks({ decks: [deck('a', 1, 'N5')] }, { decks: [deck('b', 2, 'N5')] }).decks.length, 2);
  assert.deepEqual(mergeDecks(null, null), { decks: [], removed: {} });
});

test('settings are one record: the later change wins, ties settle on the same copy', () => {
  const mine = { ...DRILL_DEFAULTS, newPerDay: 5, updatedAt: 100 };
  const theirs = { ...DRILL_DEFAULTS, newPerDay: 20, reviewCap: 50, updatedAt: 200 };
  assert.deepEqual(mergeSettings(mine, theirs), theirs);
  assert.deepEqual(mergeSettings(theirs, mine), theirs);
  assert.deepEqual(mergeSettings(mine, null), mine);
  // From before 0.8.1 (no time on either): Drive's wins, unless it was never changed.
  const oldHere = { ...DRILL_DEFAULTS, newPerDay: 5 };
  const oldThere = { ...DRILL_DEFAULTS, newPerDay: 15 };
  assert.equal(mergeSettings(oldHere, oldThere).newPerDay, 15);
  assert.equal(mergeSettings(oldHere, { ...DRILL_DEFAULTS }).newPerDay, 5);
  assert.equal(mergeSettings({ ...DRILL_DEFAULTS }, oldThere).newPerDay, 15);
  // Checked like any saved settings.
  assert.deepEqual(mergeSettings({ newPerDay: 999, updatedAt: 'x' }, null), { ...DRILL_DEFAULTS, newPerDay: 100, updatedAt: 0 });
});

test('the Drive file: only the chosen parts merge, the others stay as Drive has them', () => {
  const local = {
    days: [1, 2],
    decks: { list: [deck('a', 10)], removed: {} },
    settings: { ...DRILL_DEFAULTS, newPerDay: 7, updatedAt: 300 },
  };
  const remote = { version: 1, days: [2, 3], decks: { list: [deck('b', 20)], removed: { z: 1 } }, settings: { ...DRILL_DEFAULTS, newPerDay: 9, updatedAt: 100 } };
  // Progress only (the default): the day log merges both ways, decks and settings untouched.
  const p = mergeDrillData(local, remote, { progress: true, decks: false, settings: false });
  assert.deepEqual(p.file.days, [1, 2, 3]);
  assert.deepEqual(p.file.decks, remote.decks);
  assert.deepEqual(p.file.settings, remote.settings);
  assert.deepEqual(p.local, { days: [1, 2, 3] });
  // Everything: decks and the newer settings travel too.
  const all = mergeDrillData(local, remote, { progress: true, decks: true, settings: true });
  assert.deepEqual(all.file.decks.list.map((d) => d.id), ['a', 'b']);
  assert.deepEqual(all.local.decks.list.map((d) => d.id), ['a', 'b']);
  assert.equal(all.file.settings.newPerDay, 7);
  assert.equal(all.local.settings, undefined); // this device's settings were the later ones
  // Nothing in Drive yet: everything chosen goes up, nothing changes here.
  const first = mergeDrillData(local, {}, { progress: false, decks: true, settings: true });
  assert.deepEqual(first.local, {});
  assert.equal(first.file.days, undefined);
  assert.equal(first.file.settings.newPerDay, 7);
  // Drive's newer settings come down.
  const down = mergeDrillData({ ...local, settings: { ...local.settings, updatedAt: 50 } }, remote, { progress: false, decks: false, settings: true });
  assert.equal(down.local.settings.newPerDay, 9);
});

test('the Drive file text is canonical, so equal data hashes equal', () => {
  const a = drillText({ days: [3, 1], decks: { list: [deck('a', 1)], removed: { y: 2, x: 2 } }, settings: { ...DRILL_DEFAULTS, updatedAt: 5 } });
  const b = drillText({ settings: { updatedAt: 5, ...DRILL_DEFAULTS }, decks: { removed: { x: 2, y: 2 }, list: [deck('a', 1)] }, days: [1, 3, 3] });
  assert.equal(a, b);
  assert.deepEqual(JSON.parse(a).days, [1, 3]);
  assert.equal(drillText({}), '{"version":1}');
});
