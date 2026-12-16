// Spaced-repetition progress (SM-2 variant), keyed by card: the graph node id for
// Kanji → Reading ("k:構", "w:構造") and "r:" + the id for Reading → Kanji, its own
// schedule (srsKey). Kept in its own localStorage key so the vocabulary data stays clean
// and portable.
//
// Record: { reps, interval, ease, due, lapses, at?, intro?, imported? }. `at` is when the
// card was last reviewed (records from before 0.6.4 have none). It lets two devices'
// progress merge card by card: the later review already contains the earlier history.
// `intro` is when it was first reviewed (from 0.8.0; older records have none and count
// as started before today), so "new cards started today" travels with the progress.
// `imported` marks a record carried over from Anki, until its first review here.
// A reset is remembered as `resetAt` so a sync can't bring older reviews back.
//
// The daily plan (planToday) and the forecast (forecast) are pure functions of the
// records, the deck and the settings (loadDrillSettings).

import { STORAGE_KEYS } from './constants.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const META_KEY = 'kanji_nexus_srs_meta'; // { resetAt }
const SETTINGS_KEY = 'kanji_nexus_drill_settings'; // see loadDrillSettings

// The card key for a node in a direction: Reading → Kanji has its own schedule.
export const srsKey = (id, direction = 'kanji-to-reading') => (direction === 'reading-to-kanji' ? `r:${id}` : id);

export function loadSrs() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEYS.SRS) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_) {
    return {};
  }
}

export function loadSrsMeta() {
  try {
    return { resetAt: 0, ...JSON.parse(localStorage.getItem(META_KEY) || '{}') };
  } catch (_) {
    return { resetAt: 0 };
  }
}

// ---------------------------------------------------------------------------
// Change notifications: this tab (custom event) and other tabs (storage event).
// source: 'drill' | 'import' | 'reset' | 'sync' | 'other-tab' | …
// ---------------------------------------------------------------------------
const EVENT = 'kanji-nexus:srs';
const DATA_EVENT = 'kanji-nexus:drill-data';
export function onSrsChange(fn) {
  window.addEventListener(EVENT, (e) => fn(e.detail));
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEYS.SRS || e.key === META_KEY) fn({ source: 'other-tab' });
  });
}

// The drill's other saved data (saved decks, settings, the day log), for Drive sync and
// pages showing it. what: 'decks' | 'settings' | 'days'; source as above.
const DATA_KEYS = { kanji_nexus_drill_decks: 'decks', kanji_nexus_drill_decks_removed: 'decks', [SETTINGS_KEY]: 'settings', kanji_nexus_drill_days: 'days' };
export function notifyDrillData(what, source = 'other') {
  window.dispatchEvent(new CustomEvent(DATA_EVENT, { detail: { what, source } }));
}
export function onDrillDataChange(fn) {
  window.addEventListener(DATA_EVENT, (e) => fn(e.detail));
  window.addEventListener('storage', (e) => {
    if (DATA_KEYS[e.key]) fn({ what: DATA_KEYS[e.key], source: 'other-tab' });
  });
}

export function saveSrs(records, { source = 'other', resetAt } = {}) {
  try {
    localStorage.setItem(STORAGE_KEYS.SRS, JSON.stringify(records));
    if (resetAt !== undefined) localStorage.setItem(META_KEY, JSON.stringify({ resetAt }));
  } catch (_) {}
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { source } }));
}

export function resetSrs() {
  saveSrs({}, { source: 'reset', resetAt: Date.now() });
}

// Re-key progress after ids change (legacy migration or renames). Unmapped ids are kept.
export function remapSrs(idMap) {
  const entries = Object.entries(idMap || {});
  if (!entries.length) return;
  const records = loadSrs();
  let changed = false;
  for (const [id, toId] of entries) {
    for (const [from, to] of [[id, toId], [srsKey(id, 'reading-to-kanji'), srsKey(toId, 'reading-to-kanji')]]) {
      if (from in records && from !== to) {
        if (!(to in records)) records[to] = records[from];
        delete records[from];
        changed = true;
      }
    }
  }
  if (changed) saveSrs(records, { source: 'remap' });
}

export const freshRecord = () => ({ reps: 0, interval: 0, ease: 2.5, due: 0, lapses: 0 });

// Further along: longer interval, then more reviews.
export const moreAdvanced = (a, b) => (!a ? b : !b ? a : b.interval > a.interval || (b.interval === a.interval && b.reps > a.reps) ? b : a);

// Which of two records for the same card wins: the later review; records without a
// review time are older than any that have one; neither has one → further along.
// The winner keeps the earlier `intro` of the two, so a card started on one device and
// reviewed on another still counts as started on its first day.
export function newerRecord(a, b) {
  if (!a || !b) return a || b;
  const win = a.at || b.at ? ((b.at || 0) > (a.at || 0) ? b : a) : moreAdvanced(a, b);
  const intro = Math.min(...[a.intro, b.intro].filter(Number.isFinite));
  return Number.isFinite(intro) && win.intro !== intro ? { ...win, intro } : win;
}

// Merge two progress sets (e.g. this device and Drive). Pure.
//   → { records, resetAt }: the later reset wins and drops every review before it.
export function mergeSrs(a, b) {
  const resetAt = Math.max(a.resetAt || 0, b.resetAt || 0);
  const records = {};
  for (const id of new Set([...Object.keys(a.records || {}), ...Object.keys(b.records || {})])) {
    const rec = newerRecord(a.records?.[id], b.records?.[id]);
    if (rec && (!resetAt || (rec.at || 0) >= resetAt)) records[id] = rec;
  }
  return { records, resetAt };
}

// quality: 1 = Again, 2 = Hard, 3 = Good, 4 = Easy
export function nextSm2(record, quality, now = Date.now()) {
  let { reps, interval, ease, lapses } = record;

  const intro = record.intro || now;
  if (quality === 1) {
    return { reps: 0, interval: 0, ease: Math.max(1.3, ease - 0.2), lapses: (lapses || 0) + 1, due: now, at: now, intro };
  }

  if (reps === 0) interval = quality === 4 ? 4 : 1;
  else if (reps === 1) interval = quality === 2 ? 2 : quality === 3 ? 6 : 8;
  else {
    const mult = quality === 2 ? 1.2 : quality === 3 ? ease : ease * 1.3;
    interval = Math.max(interval + 1, Math.round(interval * mult));
  }

  if (quality === 2) ease = Math.max(1.3, ease - 0.15);
  if (quality === 4) ease += 0.15;

  return { reps: reps + 1, interval, ease: Number(ease.toFixed(2)), lapses: lapses || 0, due: now + interval * DAY_MS, at: now, intro };
}

// ---------------------------------------------------------------------------
// Daily plan
// ---------------------------------------------------------------------------
// A drill day starts at 4:00 local time, as in Anki: a session after midnight still
// counts for the evening before.
export const DAY_START_HOUR = 4;

// Midnight-free day number of a time (local), for comparing days.
export function dayOf(ts) {
  const d = new Date(ts - DAY_START_HOUR * 3_600_000);
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);
}
// When drill day `n` (from dayOf) starts, local time.
export function dayStart(n) {
  const d = new Date(n * DAY_MS);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), DAY_START_HOUR).getTime();
}

// Never reviewed here: no record, or one that was never rated (Anki-imported cards are
// carried-over reviews, so they aren't new). An "Again" keeps its card started.
export const isNew = (rec) => !rec || (!rec.intro && !rec.reps && !rec.lapses && !rec.imported);

// What was done on the day of `now`: cards started (first review) and cards reviewed
// that were started before. Each card counts once, however often it was rated.
export function doneToday(records, now = Date.now()) {
  const today = dayOf(now);
  let started = 0;
  let reviewed = 0;
  for (const rec of Object.values(records || {})) {
    if (rec.intro && dayOf(rec.intro) === today) started++;
    else if (rec.at && !rec.imported && dayOf(rec.at) === today) reviewed++;
  }
  return { started, reviewed };
}

export const DRILL_DEFAULTS = Object.freeze({ newPerDay: 10, reviewCap: null, showStreak: true });
const clampInt = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v))));

// The drill's settings, checked: newPerDay 0–100; reviewCap null (no cap) or 1–999;
// showStreak (shown unless turned off). Kept on this device with `updatedAt`, the time of
// the last change (0 for settings saved before 0.8.1), so Drive sync can let the later
// change win when the user syncs settings (core/drill-sync.js).
export function cleanSettings(raw) {
  const out = { ...DRILL_DEFAULTS };
  if (Number.isFinite(Number(raw?.newPerDay)) && raw.newPerDay !== null && raw.newPerDay !== '') out.newPerDay = clampInt(raw.newPerDay, 0, 100);
  if (raw?.reviewCap !== null && raw?.reviewCap !== '' && Number.isFinite(Number(raw?.reviewCap)) && Number(raw.reviewCap) > 0) out.reviewCap = clampInt(raw.reviewCap, 1, 999);
  if (raw?.showStreak === false) out.showStreak = false;
  return out;
}

export function loadDrillSettings() {
  try {
    return cleanSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'));
  } catch (_) {
    return { ...DRILL_DEFAULTS };
  }
}

// The settings with the time of their last change: { ...settings, updatedAt }.
export function loadSettingsRecord() {
  let raw = {};
  try {
    raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') || {};
  } catch (_) {}
  return { ...cleanSettings(raw), updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0 };
}

// Saves a change. Sync passes the record's own time and source 'sync'.
export function saveDrillSettings(patch, { updatedAt = Date.now(), source = 'drill' } = {}) {
  const next = cleanSettings({ ...loadDrillSettings(), ...patch });
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...next, updatedAt }));
  } catch (_) {}
  notifyDrillData('settings', source);
  return next;
}

// Today's cards from a deck (card keys, in deck order):
//   reviews  due cards started before, most overdue first, up to what's left of the review cap
//   fresh    new cards, up to what's left of today's new cards, shuffled with `random`
// Cards in `keep` (already in the session) are taken first, so a plan made again later
// in the day keeps the session's cards instead of swapping in others.
export function planToday({ keys, records, settings = DRILL_DEFAULTS, now = Date.now(), keep = new Set(), random = Math.random }) {
  const done = doneToday(records, now);
  const reviewsLeft = settings.reviewCap == null ? Infinity : Math.max(0, settings.reviewCap - done.reviewed);
  const newLeft = Math.max(0, settings.newPerDay - done.started);
  const due = [];
  const fresh = [];
  for (const key of keys) {
    const rec = records?.[key];
    if (isNew(rec)) fresh.push(key);
    else if (rec.due <= now) due.push(key);
  }
  const kept = (a, b) => keep.has(b) - keep.has(a);
  due.sort((a, b) => kept(a, b) || records[a].due - records[b].due);
  for (let i = fresh.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [fresh[i], fresh[j]] = [fresh[j], fresh[i]];
  }
  fresh.sort(kept); // stable: shuffled, with kept cards first
  return {
    reviews: due.slice(0, reviewsLeft),
    fresh: fresh.slice(0, newLeft),
    // Beyond today's limits, for "practice ahead" and the forecast.
    moreDue: Math.max(0, due.length - reviewsLeft),
    unseen: fresh.length,
    done,
  };
}

// What's ahead for a deck at `newPerDay` new cards a day, if every review goes well
// ("Good"): the day every card has been started (allStartedIn: days from today, 0 =
// today; null when there are new cards but none a day), and expected reviews and new
// cards for each of the next `days` days (perDay[0] is what's left today).
export function forecast({ keys, records, newPerDay, now = Date.now(), days = 30 }) {
  const today = dayOf(now);
  const end = dayStart(today + days);
  const perDay = Array.from({ length: days }, () => ({ reviews: 0, fresh: 0 }));
  const dayIndex = (t) => Math.max(0, dayOf(t) - today);
  const follow = (rec, from) => {
    // Reviews of one card inside the window, answering "Good" each time.
    let r = { ...freshRecord(), ...rec };
    let t = Math.max(r.due, from);
    while (t < end) {
      perDay[dayIndex(t)].reviews++;
      r = nextSm2(r, 3, t);
      t = r.due;
    }
  };
  let unseen = 0;
  for (const key of keys) {
    const rec = records?.[key];
    if (isNew(rec)) unseen++;
    else follow(rec, now);
  }
  const leftToday = Math.max(0, newPerDay - doneToday(records, now).started);
  let left = unseen;
  for (let d = 0; d < days && left > 0; d++) {
    const n = Math.min(left, d === 0 ? leftToday : newPerDay);
    const t = d === 0 ? now : dayStart(today + d) + 12 * 3_600_000; // midday
    perDay[d].fresh = n;
    for (let i = 0; i < n; i++) follow(nextSm2(freshRecord(), 3, t), t + 1);
    left -= n;
  }
  let allStartedIn = 0;
  if (unseen > leftToday) allStartedIn = newPerDay > 0 ? Math.ceil((unseen - leftToday) / newPerDay) : null;
  return { unseen, allStartedIn, perDay };
}

// Today's progress for the drill's home page and the session ("8 / 22 today"): cards
// done today (started and reviewed, in every deck, as the daily limits count them) and
// what today's plan for this deck still holds. `plan` is planToday's result.
export function todayProgress(plan) {
  const done = plan.done.started + plan.done.reviewed;
  const left = plan.reviews.length + plan.fresh.length;
  return { done, left, total: done + left };
}

// The forecast's headline numbers: its busiest day (index into perDay; the first if
// several tie) and the average reviews a day, rounded.
export function forecastSummary({ perDay }) {
  let peak = 0;
  let peakDay = 0;
  let sum = 0;
  perDay.forEach((d, i) => {
    sum += d.reviews;
    if (d.reviews > peak) [peak, peakDay] = [d.reviews, i];
  });
  return { peak, peakDay, average: perDay.length ? Math.round(sum / perDay.length) : 0 };
}
