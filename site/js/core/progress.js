// The drill's feedback about today (decision 001): day streaks, milestones, the
// end-of-session summary, and a backlog after a break spread over days at the review cap.
//
// Days are drill days (core/srs.js dayOf: a day starts at 4:00). The days with at least
// one rating are logged on this device (kanji_nexus_drill_days); progress records add
// the days they show (first and last review), so a streak built on another device that
// syncs progress mostly carries over.
//
// Pure apart from loadDays/logDay; tested in tests/progress.test.mjs.

import { dayOf, isNew, notifyDrillData } from './srs.js';
import { MASTERED_DAYS } from './decks.js';

// ---------------------------------------------------------------------------
// Day streaks
// ---------------------------------------------------------------------------
export const DAYS_KEY = 'kanji_nexus_drill_days';
export const MAX_DAYS = 400; // logged days kept (more than a year)

// Days with drill activity, ascending: the logged days and those the records show
// (first review, last review; Anki-imported reviews don't count).
export function activityDays(records, logged = []) {
  const days = new Set(logged.filter(Number.isInteger));
  for (const rec of Object.values(records || {})) {
    if (rec.intro) days.add(dayOf(rec.intro));
    if (rec.at && !rec.imported) days.add(dayOf(rec.at));
  }
  return [...days].sort((a, b) => a - b);
}

// The streak on day `today`: consecutive days with activity up to today, or up to
// yesterday while today's cards aren't done yet (the streak is still alive).
//   { current, best, doneToday, away }   away: days since the last activity before today
//                                        (Infinity if none)
export function streak(days, today) {
  const set = new Set(days);
  const doneToday = set.has(today);
  let current = 0;
  for (let d = doneToday ? today : today - 1; set.has(d); d--) current++;
  let best = 0;
  let run = 0;
  let prev = null;
  for (const d of [...set].sort((a, b) => a - b)) {
    run = prev !== null && d === prev + 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  const before = [...set].filter((d) => d < today);
  const away = before.length ? today - Math.max(...before) : Infinity;
  return { current, best, doneToday, away };
}

export function loadDays() {
  try {
    const raw = JSON.parse(localStorage.getItem(DAYS_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter(Number.isInteger) : [];
  } catch (_) {
    return [];
  }
}

// Saves the day log (sorted, the latest MAX_DAYS). Returns it.
export function saveDays(days, { source = 'drill' } = {}) {
  const next = [...new Set(days.filter(Number.isInteger))].sort((a, b) => a - b).slice(-MAX_DAYS);
  try {
    localStorage.setItem(DAYS_KEY, JSON.stringify(next));
  } catch (_) {}
  notifyDrillData('days', source);
  return next;
}

// Logs day `day` (once). Returns the logged days.
export function logDay(day) {
  const days = loadDays();
  return days.includes(day) ? days : saveDays([...days, day]);
}

// ---------------------------------------------------------------------------
// Milestones
// ---------------------------------------------------------------------------
export const MILESTONES = Object.freeze({
  started: [10, 25, 50, 100, 250, 500, 1000, 2000, 3000, 5000, 10000], // cards started
  mastered: [10, 25, 50, 100, 250, 500, 1000, 2000, 3000, 5000, 10000], // interval of a week or more
  streak: [3, 7, 14, 30, 50, 100, 200, 365, 500, 1000], // days in a row
});

// What milestones count, from the progress records (every card, both directions).
export function milestoneCounts(records) {
  let started = 0;
  let mastered = 0;
  for (const rec of Object.values(records || {})) {
    if (isNew(rec)) continue;
    started++;
    if (rec.interval >= MASTERED_DAYS) mastered++;
  }
  return { started, mastered };
}

// Milestones passed between two counts ({ started?, mastered?, streak? }), in the
// order of MILESTONES: [{ kind, value }]. Kinds missing from either side are skipped.
export function milestonesCrossed(before, after) {
  const out = [];
  for (const [kind, steps] of Object.entries(MILESTONES)) {
    const a = before?.[kind];
    const b = after?.[kind];
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    for (const value of steps) if (a < value && value <= b) out.push({ kind, value });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Session summary
// ---------------------------------------------------------------------------
// A session's numbers: cards rated, right the first time they came up (Good or Easy),
// "Again" presses, new cards started, and the milestones passed.
export const emptyStats = () => ({ cards: 0, firstTry: 0, again: 0, fresh: 0, milestones: [] });

export function cleanStats(raw) {
  const out = emptyStats();
  for (const k of ['cards', 'firstTry', 'again', 'fresh']) if (Number.isInteger(raw?.[k]) && raw[k] >= 0) out[k] = raw[k];
  if (Array.isArray(raw?.milestones)) out.milestones = raw.milestones.filter((m) => MILESTONES[m?.kind] && Number.isInteger(m.value)).map(({ kind, value }) => ({ kind, value }));
  return out;
}

// After one rating: quality 1–4, first (the card's first rating in this session),
// wasNew (the card had never been rated), milestones passed by it.
export function addRating(stats, { quality, first, wasNew, milestones = [] }) {
  return {
    cards: stats.cards + (first ? 1 : 0),
    firstTry: stats.firstTry + (first && quality >= 3 ? 1 : 0),
    again: stats.again + (quality === 1 ? 1 : 0),
    fresh: stats.fresh + (first && wasNew ? 1 : 0),
    milestones: [...stats.milestones, ...milestones],
  };
}

// Share of cards right the first time, as a whole percentage (null before any card).
export const accuracy = (stats) => (stats.cards ? Math.round((stats.firstTry / stats.cards) * 100) : null);

// ---------------------------------------------------------------------------
// Backlog
// ---------------------------------------------------------------------------
export const BACKLOG_MIN = 50; // due reviews after a break that count as a backlog
export const SPREAD_DAYS = 5; // a suggested cap clears a backlog in about this many days
export const MIN_CAP = 20;

// Reviews piled up beyond what a day should hold, from today's plan (core/srs.js
// planToday: reviews left today, moreDue beyond the cap), the cap and the days away:
//   with a cap:   reviews wait beyond it → { waiting, cap, days }   (days after today)
//   without one:  after 2+ days away, BACKLOG_MIN or more due → { waiting, cap: null,
//                 suggested, days } (a cap that spreads them over about SPREAD_DAYS days)
//   otherwise null
// New reviews keep coming due meanwhile, so `days` is a lower bound.
export function backlog({ reviews, moreDue, cap, away }) {
  if (cap != null) return moreDue > 0 ? { waiting: moreDue, cap, days: Math.ceil(moreDue / cap) } : null;
  if (!(away >= 2) || reviews < BACKLOG_MIN) return null;
  const suggested = Math.max(MIN_CAP, Math.ceil(reviews / SPREAD_DAYS));
  return { waiting: reviews, cap: null, suggested, days: Math.ceil(reviews / suggested) };
}
