// Drill scheduling (SM-2) and merging progress from two devices.
import test from 'node:test';
import assert from 'node:assert/strict';
import { freshRecord, nextSm2, mergeSrs, newerRecord } from '../site/js/core/srs.js';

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
});
