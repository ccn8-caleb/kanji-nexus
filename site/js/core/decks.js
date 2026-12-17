// Decks: saved filters over the drill's cards, never separate progress (decision 001).
// A deck picks cards by kind, map or cluster, component family, status, tags and
// direction; progress stays per card (core/srs.js), so switching decks never loses or
// resets anything, and the daily limits apply to the whole drill, not per deck.
//
// Filters (the drill's current ones, and each saved deck's):
//   scope      'map' (the open map) | 'all' (every map) | a map id (that map)
//   deckType   'all' | 'word' | 'kanji' | 'component' (c:氵 cards, Kanji → Reading only)
//   direction  'kanji-to-reading' | 'reading-to-kanji'
//   tags       grammar tags; a card with any of them (none = every card)
//   cluster    null | a kanji id: the cluster (kanji joined by shared words) it's in
//   component  null | a component (氵): the kanji that contain it and their words
//   status     'all' | 'new' | 'due' | 'learning' | 'mastered' (in the deck's direction)
//
// Saved decks are kept on this device (kanji_nexus_drill_decks), like the daily settings.
// Pure apart from loadDecks/saveDecks; tested in tests/decks.test.mjs.

import { GRAMMAR_TAGS } from './constants.js';
import { isNew, srsKey, notifyDrillData } from './srs.js';

export const DECKS_KEY = 'kanji_nexus_drill_decks';
export const KINDS = ['all', 'word', 'kanji', 'component'];
export const DIRECTIONS = ['kanji-to-reading', 'reading-to-kanji'];
export const STATUSES = ['all', 'new', 'due', 'learning', 'mastered'];
export const MASTERED_DAYS = 7; // interval from which a card counts as mastered

export const DEFAULT_FILTERS = Object.freeze({ scope: 'map', deckType: 'all', direction: 'kanji-to-reading', tags: [], cluster: null, component: null, status: 'all' });

const oneOf = (v, list, fallback) => (list.includes(v) ? v : fallback);
const str = (v) => (typeof v === 'string' && v ? v : null);

// Filters, checked: unknown values fall back to the defaults. `tagFilter` is the single
// tag sessions saved before decks (0.7.4 and earlier) kept.
export function cleanFilters(raw = {}) {
  const tagIds = new Set(GRAMMAR_TAGS.map((g) => g.id));
  const tags = Array.isArray(raw.tags) ? raw.tags : raw.tagFilter && raw.tagFilter !== 'all' ? [raw.tagFilter] : [];
  return {
    scope: str(raw.scope) || 'map',
    deckType: oneOf(raw.deckType, KINDS, 'all'),
    direction: oneOf(raw.direction, DIRECTIONS, 'kanji-to-reading'),
    tags: [...new Set(tags.filter((t) => tagIds.has(t)))].sort(),
    cluster: str(raw.cluster)?.startsWith('k:') ? raw.cluster : null,
    component: str(raw.component),
    status: oneOf(raw.status, STATUSES, 'all'),
  };
}

export const sameFilters = (a, b) => JSON.stringify(cleanFilters(a)) === JSON.stringify(cleanFilters(b));

// Does a card's progress record (in the deck's direction) have this status?
//   new        never reviewed here
//   due        started and due now
//   learning   started, interval under a week
//   mastered   interval of a week or more
export function hasStatus(rec, status, now = Date.now()) {
  if (status === 'all') return true;
  if (status === 'new') return isNew(rec);
  if (isNew(rec)) return false;
  if (status === 'due') return rec.due <= now;
  if (status === 'mastered') return rec.interval >= MASTERED_DAYS;
  return rec.interval < MASTERED_DAYS; // learning
}

// The node ids of the cluster that kanji `kanjiId` is in, in each graph that has it
// (graph.clusters(): kanji joined by the words they share). Empty when no graph has it.
export function clusterIds(graphs, kanjiId) {
  const ids = new Set();
  for (const g of graphs) {
    const c = g.clusters().find((cl) => cl.kanji.some((k) => k.id === kanjiId));
    if (c) for (const n of [...c.kanji, ...c.words]) ids.add(n.id);
  }
  return ids;
}

// A component's family: its own card, the kanji in the graphs that contain it (parts:
// kanji → its components, from kanji-info's data) and the words written with those kanji.
export function familyIds(graphs, parts, component) {
  const ids = new Set(parts ? [`c:${component}`] : []);
  for (const g of graphs) {
    for (const k of g.kanji.values()) {
      if (!parts?.[k.label]?.includes(component)) continue;
      ids.add(k.id);
      for (const w of g.children.get(k.id) || []) ids.add(w);
    }
  }
  return ids;
}

// What a deck's cluster and component filters allow, worked out once per deck:
//   { cluster: Set | null, family: Set | null }   (null: no such filter)
// parts: kanji-info's component lists; without them (data not installed or not loaded
// yet) a component filter matches nothing rather than everything.
export function deckContext(filters, graphs, parts) {
  return {
    cluster: filters.cluster ? clusterIds(graphs, filters.cluster) : null,
    family: filters.component ? familyIds(graphs, parts, filters.component) : null,
  };
}

// Is a card in the deck? card: { id, kind, tags?, reading?, kanji? (a component card's
// kanji labels) }; ctx from deckContext, plus the progress records and the time for the
// status filter. A component card has no reading to ask for, so it's Kanji → Reading
// only, and it's in a cluster when two or more of its kanji are.
export function inDeck(card, filters, { cluster = null, family = null, records = {}, now = Date.now() } = {}) {
  if (filters.deckType !== 'all' && card.kind !== filters.deckType) return false;
  if (filters.tags.length && !filters.tags.some((t) => card.tags?.includes(t))) return false;
  const component = card.kind === 'component';
  if (filters.direction === 'reading-to-kanji' && (component || !card.reading)) return false;
  if (cluster && !(component ? (card.kanji || []).filter((k) => cluster.has(`k:${k}`)).length >= 2 : cluster.has(card.id))) return false;
  if (family && !family.has(card.id)) return false;
  return hasStatus(records[srsKey(card.id, filters.direction)], filters.status, now);
}

// ---------------------------------------------------------------------------
// Saved decks: [{ id, name, filters, updatedAt }], in the order they were saved.
// updatedAt is the time of the last save (0 for decks saved before 0.8.1). Removed decks
// are remembered as { id: time } (DECKS_REMOVED_KEY) so a Drive sync of saved decks
// doesn't bring one back from another device (core/drill-sync.js mergeDecks).
// ---------------------------------------------------------------------------
export const MAX_NAME = 40;
export const DECKS_REMOVED_KEY = 'kanji_nexus_drill_decks_removed';
export const MAX_REMOVED = 200; // removals remembered (the latest)

export function cleanDecks(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const d of raw) {
    const name = typeof d?.name === 'string' ? d.name.trim().slice(0, MAX_NAME) : '';
    const id = str(d?.id);
    if (!name || !id || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name, filters: cleanFilters(d.filters), updatedAt: Number.isFinite(d.updatedAt) && d.updatedAt > 0 ? d.updatedAt : 0 });
  }
  return out;
}

// { id: time } with string ids and positive times, the latest MAX_REMOVED.
export function cleanRemoved(raw) {
  const entries = Object.entries(raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}).filter(([id, at]) => id && Number.isFinite(at) && at > 0);
  return Object.fromEntries(entries.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, MAX_REMOVED));
}

export function loadDecks() {
  try {
    return cleanDecks(JSON.parse(localStorage.getItem(DECKS_KEY) || '[]'));
  } catch (_) {
    return [];
  }
}

export function loadRemovedDecks() {
  try {
    return cleanRemoved(JSON.parse(localStorage.getItem(DECKS_REMOVED_KEY) || '{}'));
  } catch (_) {
    return {};
  }
}

// Saves the list. Decks that were saved before and aren't in it any more are remembered
// as removed now; sync passes the merged removals itself (and source 'sync').
export function saveDecks(decks, { removed, source = 'drill', now = Date.now() } = {}) {
  const clean = cleanDecks(decks);
  let gone = removed;
  if (!gone) {
    const keep = new Set(clean.map((d) => d.id));
    gone = loadRemovedDecks();
    for (const d of loadDecks()) if (!keep.has(d.id)) gone[d.id] = now;
  }
  try {
    localStorage.setItem(DECKS_KEY, JSON.stringify(clean));
    localStorage.setItem(DECKS_REMOVED_KEY, JSON.stringify(cleanRemoved(gone)));
  } catch (_) {}
  notifyDrillData('decks', source);
  return clean;
}

// Adds a deck, or replaces the one with the same name (case and spacing ignored).
//   → the new list. newId makes the id (tests pass a fixed one); now stamps updatedAt.
export function addDeck(decks, name, filters, newId = () => `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, now = Date.now()) {
  const clean = String(name || '').trim().slice(0, MAX_NAME);
  if (!clean) return decks;
  const key = (s) => s.toLowerCase().replace(/\s+/g, ' ');
  const existing = decks.find((d) => key(d.name) === key(clean));
  const deck = { id: existing?.id || newId(), name: clean, filters: cleanFilters(filters), updatedAt: now };
  return existing ? decks.map((d) => (d === existing ? deck : d)) : [...decks, deck];
}

export const removeDeck = (decks, id) => decks.filter((d) => d.id !== id);
