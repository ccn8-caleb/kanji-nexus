// Decks (site/js/core/decks.js): saved filters over the drill's cards, checked; which
// cards a deck takes (kind, tags, direction, cluster, component family, status); and the
// saved list on this device.
import './dom-stub.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyDoc } from '../site/js/core/schema.js';
import { addWord, addKanji } from '../site/js/core/ops.js';
import { buildGraph } from '../site/js/core/graph.js';
import {
  cleanFilters, sameFilters, hasStatus, clusterIds, familyIds, deckContext, inDeck, cleanDecks, loadDecks, saveDecks, addDeck, removeDeck, DEFAULT_FILTERS, DECKS_KEY, DECKS_REMOVED_KEY, MAX_REMOVED, cleanRemoved, loadRemovedDecks,
} from '../site/js/core/decks.js';

const DAY = 86_400_000;
const NOW = 100 * DAY;

// 学 校 (学校) and 開 閉 門 (開閉, 開門) are two clusters; 山 stands alone.
function sample() {
  const doc = emptyDoc();
  for (const k of ['学', '校', '開', '閉', '門', '山']) addKanji(doc, k);
  addWord(doc, '学校', { reading: 'がっこう', tags: ['kana'] });
  addWord(doc, '開閉', { reading: 'かいへい', tags: ['suru'] });
  addWord(doc, '開門', { reading: 'かいもん', tags: ['suru', 'intransitive'] });
  addWord(doc, '山々', { reading: '' });
  return buildGraph(doc);
}
const cardsOf = (g) => [...g.kanji.values(), ...g.words.values()].map((n) => ({ ...n, tags: n.tags || [], reading: n.reading ?? (n.on?.[0] || '') }));
const parts = { 学: '子', 校: '木交', 開: '門廾', 閉: '門才', 門: '門', 山: '山' };

test('filters are checked, and old sessions\' single tag becomes a list', () => {
  assert.deepEqual(cleanFilters(), DEFAULT_FILTERS);
  assert.deepEqual(cleanFilters({ scope: '', deckType: 'x', direction: 'y', tags: ['suru', 'nope', 'suru', 'kana'], cluster: 'w:学校', component: 3, status: 'later' }), { ...DEFAULT_FILTERS, tags: ['kana', 'suru'] });
  assert.deepEqual(cleanFilters({ tagFilter: 'na-adj' }).tags, ['na-adj']);
  assert.deepEqual(cleanFilters({ tagFilter: 'all' }).tags, []);
  const f = cleanFilters({ scope: 'm1', deckType: 'word', direction: 'reading-to-kanji', cluster: 'k:開', component: '門', status: 'due' });
  assert.deepEqual(f, { scope: 'm1', deckType: 'word', direction: 'reading-to-kanji', tags: [], cluster: 'k:開', component: '門', status: 'due' });
  assert.ok(sameFilters({ tags: ['suru', 'kana'] }, { tags: ['kana', 'suru'], status: 'all' }));
  assert.ok(!sameFilters({ status: 'new' }, {}));
});

test('status: new, due, learning and mastered, by the card\'s record', () => {
  const learning = { reps: 1, interval: 1, due: NOW + DAY, intro: 1 };
  const due = { reps: 2, interval: 6, due: NOW - 1, intro: 1 };
  const mastered = { reps: 4, interval: 30, due: NOW + 9 * DAY, intro: 1 };
  assert.ok(hasStatus(undefined, 'all', NOW));
  assert.ok(hasStatus(undefined, 'new', NOW));
  assert.ok(!hasStatus(learning, 'new', NOW));
  for (const s of ['due', 'learning', 'mastered']) assert.ok(!hasStatus(undefined, s, NOW));
  assert.ok(hasStatus(due, 'due', NOW) && !hasStatus(learning, 'due', NOW));
  assert.ok(hasStatus(learning, 'learning', NOW) && hasStatus(due, 'learning', NOW) && !hasStatus(mastered, 'learning', NOW));
  assert.ok(hasStatus(mastered, 'mastered', NOW) && !hasStatus(due, 'mastered', NOW));
});

test('a cluster is every kanji and word joined to the chosen kanji', () => {
  const g = sample();
  assert.deepEqual([...clusterIds([g], 'k:閉')].sort(), ['k:閉', 'k:開', 'k:門', 'w:開門', 'w:開閉'].sort());
  assert.deepEqual([...clusterIds([g], 'k:山')].sort(), ['k:山', 'w:山々'].sort());
  assert.equal(clusterIds([g], 'k:海').size, 0);
});

test("a component's family is the kanji that contain it and their words", () => {
  const g = sample();
  assert.deepEqual([...familyIds([g], parts, '門')].sort(), ['c:門', 'k:閉', 'k:開', 'k:門', 'w:開門', 'w:開閉'].sort());
  assert.deepEqual([...familyIds([g], parts, '木')].sort(), ['c:木', 'k:校', 'w:学校']);
  assert.equal(familyIds([g], null, '門').size, 0); // no breakdown data: nothing, not everything
  assert.deepEqual(deckContext(DEFAULT_FILTERS, [g], parts), { cluster: null, family: null });
});

test('a deck takes the cards its filters pick', () => {
  const g = sample();
  const cards = cardsOf(g);
  const pick = (raw, records = {}) => {
    const f = cleanFilters(raw);
    const ctx = { ...deckContext(f, [g], parts), records, now: NOW };
    return cards.filter((c) => inDeck(c, f, ctx)).map((c) => c.id).sort();
  };
  assert.equal(pick({}).length, 10);
  assert.deepEqual(pick({ deckType: 'kanji' }), ['k:学', 'k:山', 'k:校', 'k:閉', 'k:開', 'k:門'].sort());
  assert.deepEqual(pick({ tags: ['intransitive', 'kana'] }), ['w:学校', 'w:開門']);
  assert.deepEqual(pick({ direction: 'reading-to-kanji', deckType: 'word' }), ['w:学校', 'w:開門', 'w:開閉']); // 山々 has no reading
  assert.deepEqual(pick({ cluster: 'k:開', deckType: 'word' }), ['w:開門', 'w:開閉']);
  assert.deepEqual(pick({ component: '門', tags: ['suru'] }), ['w:開門', 'w:開閉']);
  // Status reads the deck's direction: Reading → Kanji has its own records ("r:").
  const records = { 'w:学校': { reps: 1, interval: 1, due: NOW - 1, intro: 1 }, 'r:w:開閉': { reps: 1, interval: 1, due: NOW - 1, intro: 1 } };
  assert.deepEqual(pick({ status: 'due' }, records), ['w:学校']);
  assert.deepEqual(pick({ status: 'due', direction: 'reading-to-kanji' }, records), ['w:開閉']);
  assert.equal(pick({ status: 'new' }, records).length, 9);
});

test('component cards: their own kind, Kanji → Reading only, in clusters and families', () => {
  const g = sample();
  const gate = { id: 'c:門', kind: 'component', label: '門', kanji: ['開', '閉'], tags: [] };
  const tree = { id: 'c:木', kind: 'component', label: '木', kanji: ['校', '山'], tags: [] };
  const cards = [...cardsOf(g), gate, tree];
  const pick = (raw) => {
    const f = cleanFilters(raw);
    const ctx = { ...deckContext(f, [g], parts), records: {}, now: NOW };
    return cards.filter((c) => inDeck(c, f, ctx)).map((c) => c.id).sort();
  };
  assert.deepEqual(pick({ deckType: 'component' }), ['c:木', 'c:門']);
  assert.equal(pick({}).length, 12); // "All" includes them
  assert.ok(!pick({ direction: 'reading-to-kanji' }).some((id) => id.startsWith('c:')));
  assert.deepEqual(pick({ deckType: 'component', cluster: 'k:閉' }), ['c:門']); // two of its kanji are in the cluster
  assert.deepEqual(pick({ deckType: 'component', component: '木' }), ['c:木']);
  assert.deepEqual(pick({ deckType: 'component', tags: ['suru'] }), []); // components have no tags
  assert.equal(cleanFilters({ deckType: 'component' }).deckType, 'component');
});

test('saved decks: checked, added or replaced by name, removed, kept on this device', () => {
  assert.deepEqual(cleanDecks(null), []);
  assert.deepEqual(cleanDecks([{ id: 'a', name: '  ' }, { id: '', name: 'x' }, { id: 'b', name: ' N5 ', filters: { status: 'new' } }, { id: 'b', name: 'dup' }]), [{ id: 'b', name: 'N5', filters: { ...DEFAULT_FILTERS, status: 'new' }, updatedAt: 0 }]);
  assert.equal(cleanDecks([{ id: 'c', name: 'C', updatedAt: 42 }])[0].updatedAt, 42);
  let ids = 0;
  const newId = () => `d${++ids}`;
  let decks = addDeck([], 'Suru verbs', { tags: ['suru'] }, newId);
  decks = addDeck(decks, 'Gates', { component: '門' }, newId);
  decks = addDeck(decks, '  suru   VERBS ', { tags: ['suru'], status: 'due' }, newId, 500); // same name: replaced in place
  assert.deepEqual(decks.map((d) => [d.id, d.name, d.filters.status]), [['d1', 'suru   VERBS', 'due'], ['d2', 'Gates', 'all']]);
  assert.equal(decks[0].updatedAt, 500); // the save's time, for Drive sync
  assert.equal(addDeck(decks, '   ', {}, newId), decks);
  assert.equal(addDeck([], 'x'.repeat(60), {}, newId)[0].name.length, 40);
  assert.match(addDeck([], 'Default id', {})[0].id, /^d[0-9a-z]+$/);
  decks = removeDeck(decks, 'd1');
  assert.deepEqual(saveDecks(decks), decks);
  assert.deepEqual(loadDecks(), decks);
  localStorage.setItem(DECKS_KEY, '{broken');
  assert.deepEqual(loadDecks(), []);
  localStorage.removeItem(DECKS_KEY);
});

test('removed decks are remembered so a sync cannot bring them back', () => {
  localStorage.removeItem(DECKS_REMOVED_KEY);
  const a = { id: 'a', name: 'A', filters: {}, updatedAt: 1 };
  const b = { id: 'b', name: 'B', filters: {}, updatedAt: 2 };
  saveDecks([a, b], { now: 10 });
  assert.deepEqual(loadRemovedDecks(), {});
  saveDecks([b], { now: 20 }); // a removed
  assert.deepEqual(loadRemovedDecks(), { a: 20 });
  saveDecks([], { removed: { b: 30 }, source: 'sync' }); // sync passes its own removals
  assert.deepEqual(loadRemovedDecks(), { b: 30 });
  localStorage.setItem(DECKS_REMOVED_KEY, '[broken');
  assert.deepEqual(loadRemovedDecks(), {});
  // Only real entries, the latest MAX_REMOVED.
  assert.deepEqual(cleanRemoved({ x: 5, y: 'no', '': 3, z: 0, w: 7 }), { w: 7, x: 5 });
  assert.deepEqual(cleanRemoved(['x']), {});
  const many = Object.fromEntries(Array.from({ length: MAX_REMOVED + 5 }, (_, i) => [`d${i}`, i + 1]));
  const kept = cleanRemoved(many);
  assert.equal(Object.keys(kept).length, MAX_REMOVED);
  assert.equal(kept.d0, undefined);
  localStorage.removeItem(DECKS_KEY);
  localStorage.removeItem(DECKS_REMOVED_KEY);
});
