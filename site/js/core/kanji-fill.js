// A kanji's readings from KANJIDIC2 (the `o` and `k` of its entry in the kanji breakdown
// data, core/kanji-info.js): every new kanji that comes in with no readings gets all of
// them, and the inspector offers the ones a kanji doesn't have yet.
//
// Two halves:
//   * Pure functions over a doc (tested under Node, tests/kanji-fill.test.mjs).
//   * watchNewKanji(store): started once per page (core/hub.js). After each edit it looks
//     for kanji that weren't there before and have no readings (added by hand, created
//     with a word, renamed, imported from Anki into the open map, made by the clean-up),
//     loads their entries and fills them in with store.amend, so the readings join the
//     edit that added the kanji and one Undo takes both back (if another edit came in
//     while the entries loaded, they join that one). Adding never waits for it:
//     without the data (not installed, or offline before it was loaded) the kanji stays
//     empty, and Clean up this map can fill it later.

import { loadDetail } from './kanji-info.js';
import { toHiragana } from '../c8/web-core/util.js';

const bare = (r) => toHiragana(r).replace(/[.\-]/g, '');

// Kanji of the doc with no on and no kun reading.
export const emptyKanji = (doc, chars = Object.keys(doc.kanji)) =>
  chars.filter((ch) => doc.kanji[ch] && !doc.kanji[ch].on.length && !doc.kanji[ch].kun.length);

// Fills the empty kanji among chars with every reading their entry lists. infoOf(ch) →
// { o?, k? } | null | undefined. Returns the kanji it filled. Kanji that have a reading are
// never touched: what the person or their deck wrote stays.
export function fillReadings(doc, chars, infoOf) {
  const filled = [];
  for (const ch of emptyKanji(doc, chars)) {
    const info = infoOf(ch);
    if (!info?.o?.length && !info?.k?.length) continue;
    doc.kanji[ch].on = [...(info.o || [])];
    doc.kanji[ch].kun = [...(info.k || [])];
    filled.push(ch);
  }
  return filled;
}

// The entry's readings the kanji doesn't have yet (compared without okurigana dots and
// prefix dashes, and on'yomi in either kana): { on, kun }.
export function missingReadings(kanji, info) {
  const have = (list) => new Set(list.map(bare));
  const on = have(kanji?.on || []);
  const kun = have(kanji?.kun || []);
  return {
    on: (info?.o || []).filter((r) => !on.has(bare(r))),
    kun: (info?.k || []).filter((r) => !kun.has(bare(r))),
  };
}

// Entries for chars: Map ch → { o, k } | null. A kanji whose entry couldn't be loaded
// (offline) is left out.
export async function loadReadings(chars) {
  const out = new Map();
  await Promise.all(
    chars.map((ch) =>
      loadDetail(ch)
        .then((d) => out.set(ch, d))
        .catch(() => {})
    )
  );
  return out;
}

// For a doc that isn't the open map yet (a new map from an Anki import): fills every
// empty kanji. Returns the kanji it filled.
export async function fillEmptyKanji(doc) {
  const chars = emptyKanji(doc);
  if (!chars.length) return [];
  const info = await loadReadings(chars);
  return fillReadings(doc, chars, (ch) => info.get(ch));
}

// New kanji after an edit: those in doc that weren't in known.
export const newKanji = (known, doc) => Object.keys(doc.kanji).filter((ch) => !known.has(ch));

// Reasons a store change can add kanji in this tab (core/store.js). Anything else (another
// map, an undo, a whole map replaced, another tab's edit) only re-reads what's there.
const ADDS = new Set(['edit', 'field']);

// load(chars) → Map, as loadReadings (tests pass their own). settled() is the last fill's
// promise, for tests.
export function watchNewKanji(store, load = loadReadings) {
  let last = Promise.resolve();
  let known = new Set(Object.keys(store.doc.kanji));
  store.subscribe(({ reason }) => {
    const fresh = ADDS.has(reason) ? emptyKanji(store.doc, newKanji(known, store.doc)) : [];
    known = new Set(Object.keys(store.doc.kanji));
    if (!fresh.length) return;
    const mapId = store.currentMap?.id;
    last = load(fresh).then((info) => {
      if (store.currentMap?.id !== mapId) return;
      // Still there and still empty (not undone, renamed or typed into meanwhile).
      const todo = fillReadings(structuredClone(store.doc), fresh, (ch) => info.get(ch));
      if (todo.length) store.amend((doc) => fillReadings(doc, todo, (ch) => info.get(ch)));
    });
  });
  return { settled: () => last };
}
