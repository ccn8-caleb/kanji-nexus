// Drill scheduling (SM-2), merging progress from two devices, and the daily plan.
import './dom-stub.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  freshRecord, nextSm2, mergeSrs, newerRecord, srsKey, remapSrs, loadSrs, saveSrs, resetSrs, loadSrsMeta, onSrsChange, onDrillDataChange, notifyDrillData, loadDrillSettings, saveDrillSettings, loadSettingsRecord, isNew, dayOf, dayStart, DAY_START_HOUR, doneToday, cleanSettings, planToday, forecast, DRILL_DEFAULTS, todayProgress, forecastSummary,
} from '../site/js/core/srs.js';

const DAY = 86_400_000;

test('a first "Good" is due tomorrow, "Easy" in four days', () => {
  assert.equal(nextSm2(freshRecord(), 3, 0).due, DAY);
  assert.equal(nextSm2(freshRecord(), 4, 0).interval, 4);
});

test('"Again" resets the card and lowers ease, never below 1.3', () => {
  let r = { ...freshRecord(), reps: 3, interval: 20, ease: 1.35 };
  r = nextSm2(r, 1, 5);
  assert.deepEqual([r.reps, r.interval, r.ease, r.lapses, r.due], [0, 0, 1.3, 1, 5]);
});

test('intervals grow on repeated "Good"', () => {
  let r = freshRecord();
  const intervals = [];
  for (let i = 0; i < 4; i++) intervals.push((r = nextSm2(r, 3, 0)).interval);
  assert.deepEqual(intervals, [1, 6, 15, 38]);
});

test('merging keeps the later review of each card, and a reset drops older ones', () => {
  const a = { records: { x: { reps: 1, interval: 1, at: 10 }, y: { reps: 1, interval: 1, at: 1 } }, resetAt: 0 };
  const b = { records: { x: { reps: 2, interval: 6, at: 20 } }, resetAt: 5 };
  assert.deepEqual(mergeSrs(a, b), { records: { x: { reps: 2, interval: 6, at: 20 } }, resetAt: 5 });
  assert.equal(newerRecord(null, a.records.y), a.records.y);
  // The later review wins but keeps the earlier start, so "started today" stays right.
  assert.deepEqual(newerRecord({ reps: 1, at: 10, intro: 10 }, { reps: 2, at: 20 }), { reps: 2, at: 20, intro: 10 });
  assert.deepEqual(newerRecord({ reps: 1, at: 10, intro: 5 }, { reps: 2, at: 20, intro: 8 }), { reps: 2, at: 20, intro: 5 });
  const same = { reps: 2, at: 20, intro: 8 };
  assert.equal(newerRecord({ reps: 1, at: 10 }, same), same); // nothing to add: the same record
});

// A fixed "now": 2026-12-08 15:00 local time, and helpers for times around it.
const at = (d, h = 12, m = 0) => new Date(2026, 11, d, h, m).getTime();
const NOW = at(8, 15);

test('the first review stamps intro, which later reviews and "Again" keep', () => {
  const first = nextSm2(freshRecord(), 3, 100);
  assert.equal(first.intro, 100);
  assert.equal(nextSm2(first, 3, 500).intro, 100);
  assert.equal(nextSm2(first, 1, 500).intro, 100);
  // A record from before intro existed gets the time of its next review.
  assert.equal(nextSm2({ reps: 2, interval: 6, ease: 2.5, due: 0, lapses: 0 }, 3, 900).intro, 900);
  // An Anki import is only marked until its first review here.
  assert.equal(nextSm2({ ...first, imported: true }, 3, 900).imported, undefined);
});

test('Reading → Kanji has its own card key', () => {
  assert.equal(srsKey('w:構造'), 'w:構造');
  assert.equal(srsKey('w:構造', 'kanji-to-reading'), 'w:構造');
  assert.equal(srsKey('w:構造', 'reading-to-kanji'), 'r:w:構造');
});

test('drill days start at 4:00, so a session after midnight counts for the evening', () => {
  assert.equal(DAY_START_HOUR, 4);
  assert.equal(dayOf(at(9, 3, 59)), dayOf(at(8, 23)));
  assert.equal(dayOf(at(9, 4)), dayOf(at(8, 23)) + 1);
  assert.equal(dayStart(dayOf(NOW)), at(8, 4));
  assert.equal(dayStart(dayOf(NOW) + 1), at(9, 4));
});

test('new cards: never rated here; an "Again" or an Anki import is not new', () => {
  assert.ok(isNew(undefined));
  assert.ok(isNew(freshRecord()));
  assert.ok(!isNew(nextSm2(freshRecord(), 1, 1)));
  assert.ok(!isNew({ ...freshRecord(), lapses: 1 })); // "Again" before intro existed
  assert.ok(!isNew({ ...freshRecord(), reps: 2 }));
  assert.ok(!isNew({ ...freshRecord(), imported: true }));
});

test('done today: cards started and cards reviewed, each once, imports not counted', () => {
  const records = {
    a: { reps: 1, intro: at(8, 9), at: at(8, 10) }, // started today
    b: { reps: 3, intro: at(1), at: at(8, 11) }, // reviewed today
    c: { reps: 3, at: at(8, 2) }, // reviewed after midnight: still yesterday's drill day
    d: { reps: 3, at: at(8, 13), imported: true }, // imported today
    e: { reps: 2, intro: at(2), at: at(7) }, // yesterday
  };
  assert.deepEqual(doneToday(records, NOW), { started: 1, reviewed: 1 });
});

test('settings are checked and kept in range', () => {
  assert.deepEqual(cleanSettings(undefined), DRILL_DEFAULTS);
  assert.deepEqual(DRILL_DEFAULTS, { newPerDay: 10, reviewCap: null, showStreak: true });
  assert.deepEqual(cleanSettings({ newPerDay: '25', reviewCap: '120', showStreak: false }), { newPerDay: 25, reviewCap: 120, showStreak: false });
  assert.deepEqual(cleanSettings({ newPerDay: 500, reviewCap: 0 }), { newPerDay: 100, reviewCap: null, showStreak: true });
  assert.deepEqual(cleanSettings({ newPerDay: -3, reviewCap: 'x' }), { newPerDay: 0, reviewCap: null, showStreak: true });
  assert.equal(cleanSettings({ newPerDay: 0 }).newPerDay, 0);
  assert.equal(cleanSettings({ newPerDay: '' }).newPerDay, 10);
});

const deck = (n) => Array.from({ length: n }, (_, i) => `k:${i}`);

test("today's plan: due reviews first, then at most the day's new cards", () => {
  const keys = deck(650);
  const records = {
    'k:0': { reps: 2, interval: 6, due: at(8, 9) },
    'k:1': { reps: 1, interval: 1, due: at(5) }, // most overdue
    'k:2': { reps: 1, interval: 1, due: at(10) }, // not due yet
    'k:3': { reps: 0, lapses: 1, intro: at(8, 9), due: at(8, 10) }, // failed today: due again
  };
  const plan = planToday({ keys, records, now: NOW, random: () => 0.5 });
  assert.deepEqual(plan.reviews, ['k:1', 'k:0', 'k:3']);
  assert.equal(plan.fresh.length, 9); // 10 a day, one (k:3) started today
  assert.equal(plan.unseen, 646);
  assert.ok(plan.fresh.every((k) => !(k in records)));
});

test("today's plan: the review cap, and the day's new cards used up", () => {
  const keys = deck(30);
  const records = Object.fromEntries(keys.slice(0, 20).map((k, i) => [k, { reps: 2, interval: 3, due: at(8, 1) + i, intro: at(1), at: at(5) }]));
  records['k:0'].at = at(8, 9); // reviewed today
  for (const k of keys.slice(20, 30)) records[k] = { reps: 1, interval: 1, due: at(9), intro: at(8, 10), at: at(8, 10) }; // 10 started today
  const plan = planToday({ keys, records, now: NOW, settings: { newPerDay: 10, reviewCap: 5 } });
  assert.equal(plan.reviews.length, 4); // cap 5, one reviewed today
  assert.equal(plan.moreDue, 16);
  assert.deepEqual(plan.fresh, []);
  assert.deepEqual(plan.done, { started: 10, reviewed: 1 });
});

test("today's plan keeps the session's own cards when it's made again", () => {
  const keys = deck(100);
  const keep = new Set(['k:42', 'k:77']);
  const plan = planToday({ keys, records: {}, now: NOW, keep, settings: { newPerDay: 3, reviewCap: null } });
  assert.deepEqual(plan.fresh.slice(0, 2).sort(), ['k:42', 'k:77']);
  assert.equal(plan.fresh.length, 3);
});

test('forecast: when every card will have been started, and the reviews ahead', () => {
  const keys = deck(650);
  const f = forecast({ keys, records: {}, newPerDay: 10, now: NOW });
  assert.equal(f.unseen, 650);
  assert.equal(f.allStartedIn, 64); // 10 today, then 64 more days
  assert.equal(f.perDay.length, 30);
  assert.ok(f.perDay.every((d) => d.fresh === 10));
  assert.equal(f.perDay[0].reviews, 0);
  assert.equal(f.perDay[1].reviews, 10); // today's new cards, due tomorrow
  assert.ok(f.perDay[29].reviews > f.perDay[1].reviews);
  // Started today already: fewer left today.
  const started = Object.fromEntries(deck(4).map((k) => [k, { reps: 1, interval: 1, due: at(9, 15), intro: at(8, 9), at: at(8, 9) }]));
  const g = forecast({ keys, records: started, newPerDay: 10, now: NOW });
  assert.equal(g.perDay[0].fresh, 6);
  assert.equal(g.perDay[1].reviews, 10);
  // Nothing new a day: never; nothing new left: today.
  assert.equal(forecast({ keys, records: {}, newPerDay: 0, now: NOW }).allStartedIn, null);
  assert.equal(forecast({ keys: deck(5), records: {}, newPerDay: 10, now: NOW }).allStartedIn, 0);
});

test('renaming a word moves both directions\' progress; settings are saved checked', () => {
  saveSrs({ 'w:構造': { reps: 1 }, 'r:w:構造': { reps: 2 }, 'w:他': { reps: 3 } });
  remapSrs({ 'w:構造': 'w:機構' });
  assert.deepEqual(loadSrs(), { 'w:機構': { reps: 1 }, 'r:w:機構': { reps: 2 }, 'w:他': { reps: 3 } });
  assert.deepEqual(loadDrillSettings(), DRILL_DEFAULTS);
  assert.deepEqual(saveDrillSettings({ newPerDay: 15 }), { ...DRILL_DEFAULTS, newPerDay: 15 });
  assert.deepEqual(saveDrillSettings({ reviewCap: 200 }), { ...DRILL_DEFAULTS, newPerDay: 15, reviewCap: 200 });
  assert.equal(loadDrillSettings().reviewCap, 200);
  // Each change is stamped, for Drive sync (sync passes the record's own time).
  saveDrillSettings({ newPerDay: 12 }, { updatedAt: 777 });
  assert.deepEqual(loadSettingsRecord(), { ...DRILL_DEFAULTS, newPerDay: 12, reviewCap: 200, updatedAt: 777 });
  assert.ok(saveDrillSettings({}) && loadSettingsRecord().updatedAt > 777);
  localStorage.setItem('kanji_nexus_drill_settings', '{"newPerDay":5}'); // saved before 0.8.1
  assert.deepEqual(loadSettingsRecord(), { ...DRILL_DEFAULTS, newPerDay: 5, updatedAt: 0 });
  localStorage.setItem('kanji_nexus_drill_settings', '{broken');
  assert.deepEqual(loadSettingsRecord(), { ...DRILL_DEFAULTS, updatedAt: 0 });
  localStorage.removeItem('kanji_nexus_drill_settings');
});

test("today's progress: what's done today in every deck, and what this deck's plan holds", () => {
  const plan = { done: { started: 3, reviewed: 5 }, reviews: ['a', 'b'], fresh: Array(12).fill('n') };
  assert.deepEqual(todayProgress(plan), { done: 8, left: 14, total: 22 });
  assert.deepEqual(todayProgress({ done: { started: 0, reviewed: 0 }, reviews: [], fresh: [] }), { done: 0, left: 0, total: 0 });
  // From a real plan: one card started today, nine new ones left.
  const records = { 'k:0': { reps: 1, interval: 1, due: at(9), intro: at(8, 9), at: at(8, 9) } };
  assert.deepEqual(todayProgress(planToday({ keys: deck(20), records, now: NOW })), { done: 1, left: 9, total: 10 });
});

test("the forecast's busiest day and average", () => {
  const perDay = [0, 4, 9, 9, 3].map((reviews) => ({ reviews, fresh: 0 }));
  assert.deepEqual(forecastSummary({ perDay }), { peak: 9, peakDay: 2, average: 5 });
  assert.deepEqual(forecastSummary({ perDay: [] }), { peak: 0, peakDay: 0, average: 0 });
  const f = forecast({ keys: deck(650), records: {}, newPerDay: 10, now: NOW });
  const sum = forecastSummary(f);
  assert.equal(sum.peak, Math.max(...f.perDay.map((d) => d.reviews)));
  assert.equal(f.perDay[sum.peakDay].reviews, sum.peak);
});

test('a reset empties progress, remembers when, and tells listeners; bad storage reads as empty', () => {
  const real = globalThis.window;
  const target = new EventTarget();
  globalThis.window = target;
  try {
    const heard = [];
    onSrsChange((detail) => heard.push(detail.source));
    saveSrs({ 'k:構': { reps: 1 } }, { source: 'drill' });
    resetSrs();
    target.dispatchEvent(Object.assign(new Event('storage'), { key: 'kanji_nexus_srs_v1' }));
    target.dispatchEvent(Object.assign(new Event('storage'), { key: 'something_else' }));
    assert.deepEqual(heard, ['drill', 'reset', 'other-tab']);
    assert.deepEqual(loadSrs(), {});
    assert.ok(loadSrsMeta().resetAt > 0);
    // The drill's other data (decks, settings, day log): what changed and where from.
    const data = [];
    onDrillDataChange((d) => data.push(`${d.what}/${d.source}`));
    saveDrillSettings({ newPerDay: 8 }, { source: 'sync' });
    notifyDrillData('decks');
    target.dispatchEvent(Object.assign(new Event('storage'), { key: 'kanji_nexus_drill_days' }));
    target.dispatchEvent(Object.assign(new Event('storage'), { key: 'kanji_nexus_drill_decks_removed' }));
    target.dispatchEvent(Object.assign(new Event('storage'), { key: 'kanji_nexus_srs_v1' }));
    assert.deepEqual(data, ['settings/sync', 'decks/other', 'days/other-tab', 'decks/other-tab']);
  } finally {
    globalThis.window = real;
  }
  localStorage.setItem('kanji_nexus_srs_v1', '{broken');
  localStorage.setItem('kanji_nexus_srs_meta', '{broken');
  localStorage.setItem('kanji_nexus_drill_settings', '{broken');
  assert.deepEqual(loadSrs(), {});
  assert.deepEqual(loadSrsMeta(), { resetAt: 0 });
  assert.deepEqual(loadDrillSettings(), DRILL_DEFAULTS);
  for (const k of ['kanji_nexus_srs_v1', 'kanji_nexus_srs_meta', 'kanji_nexus_drill_settings']) localStorage.removeItem(k);
});
