// What Google Drive sync carries besides the maps, and how the drill's own data merges
// between this device and Drive (sync/google-drive keeps it in kanji-nexus-drill.json).
//
// Options, chosen on each device (kanji_nexus_gdrive_sync):
//   progress  card progress (kanji-nexus-srs.json, as before) and the streak's day log
//   decks     saved decks
//   settings  new cards a day, the review cap, the streak line
// Progress is on by default, so nothing changes for people already syncing; decks and
// settings are off until chosen. Turning one off stops syncing that part and deletes
// nothing, here or in Drive.
//
// Merges can't lose data: days are a union; decks merge by id, the later save winning,
// and a removal wins only over saves before it; settings are one record, the later
// change winning. Pure apart from loadSyncOptions/saveSyncOptions; tested in
// tests/drill-sync.test.mjs.

import { DRILL_DEFAULTS, cleanSettings } from './srs.js';
import { cleanDecks, cleanRemoved } from './decks.js';
import { MAX_DAYS } from './progress.js';

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------
export const SYNC_OPTIONS_KEY = 'kanji_nexus_gdrive_sync';
export const SYNC_PARTS = ['progress', 'decks', 'settings'];
export const SYNC_DEFAULTS = Object.freeze({ progress: true, decks: false, settings: false });

export function cleanSyncOptions(raw) {
  const out = { ...SYNC_DEFAULTS };
  for (const k of SYNC_PARTS) if (typeof raw?.[k] === 'boolean') out[k] = raw[k];
  return out;
}

export function loadSyncOptions() {
  try {
    return cleanSyncOptions(JSON.parse(localStorage.getItem(SYNC_OPTIONS_KEY) || '{}'));
  } catch (_) {
    return { ...SYNC_DEFAULTS };
  }
}

export function saveSyncOptions(patch) {
  const next = cleanSyncOptions({ ...loadSyncOptions(), ...patch });
  try {
    localStorage.setItem(SYNC_OPTIONS_KEY, JSON.stringify(next));
  } catch (_) {}
  return next;
}

// ---------------------------------------------------------------------------
// Merges
// ---------------------------------------------------------------------------

// Day log: every day either side has, ascending, the latest MAX_DAYS.
export function mergeDays(a, b) {
  const days = new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])].filter(Number.isInteger));
  return [...days].sort((x, y) => x - y).slice(-MAX_DAYS);
}

// Saved decks: { decks, removed } from each side → the merged { decks, removed }.
// Per id the later save wins (this device on a tie); a removal drops the deck unless it
// was saved again after it, and is then forgotten. This device's order comes first, then
// decks only the other side has, in its order. Two decks with the same name both stay.
export function mergeDecks(local, remote) {
  const removed = { ...cleanRemoved(remote?.removed) };
  for (const [id, at] of Object.entries(cleanRemoved(local?.removed))) removed[id] = Math.max(removed[id] || 0, at);
  const byId = new Map();
  for (const d of [...cleanDecks(local?.decks), ...cleanDecks(remote?.decks)]) {
    const seen = byId.get(d.id);
    if (!seen || d.updatedAt > seen.updatedAt) byId.set(d.id, d);
  }
  const decks = [];
  for (const d of byId.values()) {
    if (removed[d.id] && removed[d.id] >= d.updatedAt) continue;
    delete removed[d.id];
    decks.push(d);
  }
  return { decks, removed: cleanRemoved(removed) };
}

const isDefault = (s) => Object.keys(DRILL_DEFAULTS).every((k) => s[k] === DRILL_DEFAULTS[k]);

// Settings: one record { ...settings, updatedAt }; the later change wins. On a tie
// (settings from before 0.8.1 have no time) Drive's wins, unless Drive's were never
// changed and this device's were, so both devices settle on the same record.
export function mergeSettings(local, remote) {
  const rec = (r) => ({ ...cleanSettings(r), updatedAt: Number.isFinite(r?.updatedAt) ? r.updatedAt : 0 });
  const a = rec(local);
  if (!remote) return a;
  const b = rec(remote);
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? a : b;
  return isDefault(b) && !isDefault(a) ? a : b;
}

// ---------------------------------------------------------------------------
// The Drive file
// ---------------------------------------------------------------------------
// { version, days?, decks?: { list, removed }, settings? }: a part is there once a
// device has synced it. Canonical text, so equal data hashes equal.
export function drillText(data) {
  const out = { version: 1 };
  if (data?.days) out.days = mergeDays(data.days, []);
  if (data?.decks) {
    const removed = cleanRemoved(data.decks.removed);
    out.decks = { list: cleanDecks(data.decks.list), removed: Object.fromEntries(Object.keys(removed).sort().map((id) => [id, removed[id]])) };
  }
  if (data?.settings) out.settings = mergeSettings(data.settings, null);
  return JSON.stringify(out);
}

// Merges this device's data with Drive's for the parts chosen in `options`.
//   local   { days, decks: { list, removed }, settings }   (this device)
//   remote  the Drive file's content ({} if there is none)
//   → { file, local }  file: the Drive file's new content (parts not chosen are kept as
//                      Drive has them); local: the parts to save on this device, only
//                      those that changed
export function mergeDrillData(local, remote, options) {
  const file = { ...(remote || {}) };
  const changed = {};
  const differs = (x, y) => JSON.stringify(x) !== JSON.stringify(y);
  if (options.progress) {
    file.days = mergeDays(local.days, remote?.days);
    if (differs(file.days, mergeDays(local.days, []))) changed.days = file.days;
  }
  if (options.decks) {
    const m = mergeDecks({ decks: local.decks?.list, removed: local.decks?.removed }, { decks: remote?.decks?.list, removed: remote?.decks?.removed });
    file.decks = { list: m.decks, removed: m.removed };
    if (differs(m.decks, cleanDecks(local.decks?.list)) || differs(m.removed, cleanRemoved(local.decks?.removed))) changed.decks = file.decks;
  }
  if (options.settings) {
    file.settings = mergeSettings(local.settings, remote?.settings);
    if (differs(file.settings, mergeSettings(local.settings, null))) changed.settings = file.settings;
  }
  return { file, local: changed };
}
