// The drill's feedback about today (site/js/core/progress.js): day streaks from the
// logged days and the progress records, milestones, the session summary and the backlog.
import './dom-stub.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { dayOf, dayStart } from '../site/js/core/srs.js';
import {
  activityDays, streak, loadDays, logDay, saveDays, DAYS_KEY, MAX_DAYS, milestoneCounts, milestonesCrossed, MILESTONES,
  emptyStats, cleanStats, addRating, accuracy, backlog, BACKLOG_MIN, SPREAD_DAYS, MIN_CAP,
} from '../site/js/core/progress.js';

const NOW = new Date(2026, 11, 16, 15).getTime();
const TODAY = dayOf(NOW);
const at = (day, hour = 12) => dayStart(day) + (hour - 4) * 3_600_000;

test('activity days come from the log and from first and last reviews', () => {
  const records = {
    'k:学': { intro: at(TODAY - 5), at: at(TODAY - 1) },
    'w:学校': { intro: at(TODAY - 5), at: at(TODAY - 5) },
    'k:山': { at: at(TODAY - 40), imported: true }, // an Anki review isn't drill activity
  };
  assert.deepEqual(activityDays(records, [TODAY - 2, TODAY - 2, 'x']), [TODAY - 5, TODAY - 2, TODAY - 1]);
  assert.deepEqual(activityDays(null), []);
  // 3:00 still counts for the day before (a drill day starts at 4:00).
  assert.deepEqual(activityDays({ a: { at: at(TODAY, 3 + 24) } }), [TODAY]);
});

test("the streak counts days in a row, and stays alive until today's cards are done", () => {
  const days = [TODAY - 9, TODAY - 8, TODAY - 7, TODAY - 6, TODAY - 3, TODAY - 2, TODAY - 1];
  assert.deepEqual(streak(days, TODAY), { current: 3, best: 4, doneToday: false, away: 1 });
  assert.deepEqual(streak([...days, TODAY], TODAY), { current: 4, best: 4, doneToday: true, away: 1 });
  assert.deepEqual(streak([TODAY - 4], TODAY), { current: 0, best: 1, doneToday: false, away: 4 });
  assert.deepEqual(streak([TODAY], TODAY), { current: 1, best: 1, doneToday: true, away: Infinity });
  assert.deepEqual(streak([], TODAY), { current: 0, best: 0, doneToday: false, away: Infinity });
});

test('active days are logged on this device, once each, the latest kept', () => {
  localStorage.removeItem(DAYS_KEY);
  assert.deepEqual(loadDays(), []);
  logDay(TODAY);
  assert.deepEqual(logDay(TODAY), [TODAY]);
  assert.deepEqual(logDay(TODAY - 3), [TODAY - 3, TODAY]);
  localStorage.setItem(DAYS_KEY, JSON.stringify(Array.from({ length: MAX_DAYS }, (_, i) => i)));
  assert.equal(logDay(MAX_DAYS + 5).length, MAX_DAYS);
  assert.equal(loadDays()[0], 1);
  localStorage.setItem(DAYS_KEY, '{broken');
  assert.deepEqual(loadDays(), []);
  localStorage.setItem(DAYS_KEY, '{"a":1}');
  assert.deepEqual(loadDays(), []);
  // Sync saves a merged log: checked, sorted, once each.
  assert.deepEqual(saveDays([5, 3, 5, 'x', 1.5], { source: 'sync' }), [3, 5]);
  assert.deepEqual(loadDays(), [3, 5]);
  localStorage.removeItem(DAYS_KEY);
});

test('milestones: cards started and mastered, and streaks, each passed once', () => {
  const records = {
    a: { reps: 3, interval: 9, intro: 1 },
    'r:a': { reps: 1, interval: 1, intro: 1 },
    b: { reps: 0, interval: 0, due: 0 }, // never rated
    c: { reps: 2, interval: 0, lapses: 1 },
  };
  assert.deepEqual(milestoneCounts(records), { started: 3, mastered: 1 });
  assert.deepEqual(milestoneCounts(null), { started: 0, mastered: 0 });
  assert.deepEqual(milestonesCrossed({ started: 9, mastered: 24, streak: 6 }, { started: 10, mastered: 25, streak: 7 }), [
    { kind: 'started', value: 10 },
    { kind: 'mastered', value: 25 },
    { kind: 'streak', value: 7 },
  ]);
  assert.deepEqual(milestonesCrossed({ started: 10 }, { started: 10 }), []); // already there
  assert.deepEqual(milestonesCrossed({ started: 20 }, { started: 120 }), [{ kind: 'started', value: 25 }, { kind: 'started', value: 50 }, { kind: 'started', value: 100 }]);
  assert.deepEqual(milestonesCrossed({ started: 1 }, { started: 30, streak: 3 }), [{ kind: 'started', value: 10 }, { kind: 'started', value: 25 }]); // no streak before: skipped
  assert.deepEqual(milestonesCrossed(null, null), []);
  assert.ok(Object.values(MILESTONES).every((steps) => steps.every((v, i) => i === 0 || v > steps[i - 1])));
});

test('the session summary counts cards, first tries, agains and new cards', () => {
  let s = emptyStats();
  assert.equal(accuracy(s), null);
  s = addRating(s, { quality: 3, first: true, wasNew: true, milestones: [{ kind: 'started', value: 10 }] });
  s = addRating(s, { quality: 1, first: true, wasNew: false });
  s = addRating(s, { quality: 4, first: false, wasNew: false }); // the "Again" card, back again
  s = addRating(s, { quality: 2, first: true, wasNew: false });
  assert.deepEqual(s, { cards: 3, firstTry: 1, again: 1, fresh: 1, milestones: [{ kind: 'started', value: 10 }] });
  assert.equal(accuracy(s), 33);
  assert.deepEqual(cleanStats(s), s);
  assert.deepEqual(cleanStats({ cards: -1, firstTry: 2.5, again: '3', fresh: 4, milestones: [{ kind: 'nope', value: 1 }, { kind: 'streak', value: 3, extra: 1 }] }), { ...emptyStats(), fresh: 4, milestones: [{ kind: 'streak', value: 3 }] });
  assert.deepEqual(cleanStats(null), emptyStats());
});

test('a backlog after a break is spread over days at the review cap', () => {
  // With a cap: what waits beyond it, and the days it takes.
  assert.deepEqual(backlog({ reviews: 30, moreDue: 70, cap: 30, away: 1 }), { waiting: 70, cap: 30, days: 3 });
  assert.equal(backlog({ reviews: 12, moreDue: 0, cap: 30, away: 9 }), null);
  // Without one: after two or more days away, a suggested cap.
  assert.deepEqual(backlog({ reviews: 180, moreDue: 0, cap: null, away: 4 }), { waiting: 180, cap: null, suggested: 36, days: SPREAD_DAYS });
  assert.deepEqual(backlog({ reviews: BACKLOG_MIN, moreDue: 0, cap: null, away: 2 }), { waiting: BACKLOG_MIN, cap: null, suggested: MIN_CAP, days: 3 });
  assert.equal(backlog({ reviews: 180, moreDue: 0, cap: null, away: 1 }), null); // drilled yesterday
  assert.equal(backlog({ reviews: BACKLOG_MIN - 1, moreDue: 0, cap: null, away: 30 }), null);
  assert.equal(backlog({ reviews: 300, moreDue: 0, cap: null, away: Infinity }).suggested, 60); // first time on this device
});
