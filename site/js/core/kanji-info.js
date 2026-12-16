// Kanji breakdown: each kanji's 部首 (classical radical, named by its shape and position)
// and all its components, from the data `kanjinexus kanji build` writes to site/kanji/ at
// deploy time (KANJIDIC2, KRADFILE/RADKFILE and KanjiVG; format in tools/kanjinexus/kanji.go).
//
// Two halves:
//   * Pure functions over the data (radicalInfo, componentInfo, kanjiWith…), tested
//     under Node (tests/kanji-info.test.mjs).
//   * Loaders: radicals.json, parts.json, components.json and meta.json once per page, and one
//     detail shard per block of 256 code points as kanji are opened. The service worker
//     caches what was used, so it keeps working offline.
//
// Without site/kanji/ (local development before running the build) the loaders return
// null and pages show no breakdown; this is logged once.

import { BUILD } from './version.js';
import { dictionaryLinks } from './constants.js';
import { isKanji } from '../c8/web-core/util.js';

const BASE = new URL('../../kanji/', import.meta.url);
const dataFile = (name) => new URL(`${name}?v=${encodeURIComponent(BUILD)}`, BASE);

// ---------------------------------------------------------------------------
// Pure
// ---------------------------------------------------------------------------

// Where a radical sits, as KanjiVG names it. '' = the radical is the whole kanji.
export const POSITIONS = {
  left: { ja: '偏（へん）', en: 'left side' },
  right: { ja: '旁（つくり）', en: 'right side' },
  top: { ja: '冠（かんむり）', en: 'top' },
  bottom: { ja: '脚（あし）', en: 'bottom' },
  tare: { ja: '垂（たれ）', en: 'hangs over the left' },
  nyo: { ja: '繞（にょう）', en: 'wraps the bottom left' },
  kamae: { ja: '構（かまえ）', en: 'encloses' },
  '': { ja: 'この字自体', en: 'the whole kanji' },
};

// 部首 of a kanji from its detail entry ({ r, f?, p? }):
//   { n, ch (radical as listed), shape (as it appears), ja (name), en, pos ('' | 'left' … | null) }
// The name follows the shape first (氵 さんずい, wherever it is), then the position of the
// usual shape (言 on the left: ごんべん), else the radical's own name (言 げん).
export function radicalInfo(table, detail) {
  const r = detail && table?.radicals[detail.r - 1];
  if (!r) return null;
  const shape = detail.f || r.ch;
  const pos = detail.p ?? null;
  const ja = (shape !== r.ch && r.forms?.[shape]) || (pos && r.pos?.[pos]) || r.ja;
  return { n: detail.r, ch: r.ch, shape, ja, en: r.en, pos };
}

// Shape → { n, ja } for naming components: a radical's usual form, then its named variant
// shapes (氵, 刂). Other spellings (母 for 毋) are left to the component's own meaning.
const shapeIndexes = new WeakMap();
function shapeIndex(table) {
  let idx = shapeIndexes.get(table);
  if (idx) return idx;
  idx = new Map();
  table.radicals.forEach((r, i) => idx.set(r.ch, { n: i + 1, ja: r.ja, en: r.en }));
  table.radicals.forEach((r, i) => {
    for (const [shape, ja] of Object.entries(r.forms || {})) if (!idx.has(shape)) idx.set(shape, { n: i + 1, ja, en: r.en });
  });
  shapeIndexes.set(table, idx);
  return idx;
}

// A component (as in parts.json): { ch, ja?, en?, strokes?, n? (radical number, if it is one) }
// Named by the table's own component names (个 = ひとやね), else as a radical, else by its
// meaning as a kanji (五 "five").
export function componentInfo(table, components, ch) {
  const [strokes, meaning] = components?.[ch] || [];
  const own = table?.components?.[ch];
  if (own) return { ch, strokes, ja: own.ja, en: own.en, n: undefined };
  const rad = table ? shapeIndex(table).get(ch) : null;
  return { ch, strokes, ja: rad?.ja, en: rad?.en || meaning, n: rad?.n };
}

// The character to draw for a shape: the data keeps precise shapes (⻏ right, ⻖ left),
// but those in the CJK Radicals Supplement are missing from many fonts, so they're drawn
// with a common equivalent (阝).
export const glyph = (table, ch) => table?.display?.[ch] || ch;

// Components of a kanji, in parts.json order (fewest strokes first).
export const componentsOf = (parts, ch) => (parts?.[ch] ? [...parts[ch]] : []);

// Is component `c` this kanji's 部首? (its shape there, or the radical as listed)
export const isRadicalComponent = (rad, c) => Boolean(rad) && (c === rad.shape || c === rad.ch);

// Kanji (labels) in `labels` that contain component `c`.
export function kanjiWith(parts, labels, c) {
  const out = [];
  for (const label of labels) if (parts?.[label]?.includes(c)) out.push(label);
  return out;
}

// Component → kanji labels containing it, over a set of kanji. Single-stroke components
// (一 丨 丶 丿 乙 亅) are in nearly everything, so they're left out unless asked for.
export function componentIndex(parts, components, labels, { minStrokes = 2 } = {}) {
  const idx = new Map();
  for (const label of labels) {
    for (const c of componentsOf(parts, label)) {
      if ((components?.[c]?.[0] ?? 0) < minStrokes) continue;
      if (!idx.has(c)) idx.set(c, []);
      idx.get(c).push(label);
    }
  }
  return idx;
}

// Components that two or more of `labels` (a map's kanji) share: the drill's component
// cards (decision 001). [{ ch, kanji: [labels] }], most shared first, then by code point.
// A kanji that is the component itself (門 among 門's parts) doesn't count toward it.
export function sharedComponents(parts, components, labels, { min = 2, minStrokes = 2 } = {}) {
  const out = [];
  for (const [ch, ks] of componentIndex(parts, components, new Set(labels), { minStrokes })) {
    const kanji = ks.filter((k) => k !== ch);
    if (kanji.length >= min) out.push({ ch, kanji });
  }
  return out.sort((a, b) => b.kanji.length - a.kanji.length || (a.ch < b.ch ? -1 : a.ch > b.ch ? 1 : 0));
}

// A component card's id and what it shows: front the shape (drawn with glyph()), back its
// name, meaning, radical number if it is one, strokes and the kanji containing it.
export const COMPONENT_PREFIX = 'c:';
export function componentCard(table, components, { ch, kanji }) {
  const info = componentInfo(table, components, ch);
  return { id: COMPONENT_PREFIX + ch, kind: 'component', ch, label: glyph(table, ch), name: info.ja || '', meaning: info.en || '', n: info.n, strokes: info.strokes, kanji: [...kanji] };
}

// The 部首 line on a kanji card's back: shape to draw, name, meaning, radical number and
// where it sits ({ ja, en } from POSITIONS, null if unknown). null without an entry.
export function radicalLine(table, detail) {
  const rad = radicalInfo(table, detail);
  if (!rad) return null;
  return { shape: glyph(table, rad.shape), ja: rad.ja, en: rad.en, n: rad.n, pos: rad.pos !== null ? POSITIONS[rad.pos] || null : null };
}

// Pages about a radical, for the inspector's "look up the radical" links (styled like
// the dictionary links): its 漢字辞典オンライン page (every kanji filed under it), the
// Japanese and English Wikipedia articles, and the Wiktionary entry for the shape it
// takes in this kanji (氵 rather than 水).
export function radicalLinks(table, rad) {
  const r = rad && table?.radicals[rad.n - 1];
  if (!r) return [];
  const links = [];
  if (r.jitenon) links.push({ name: '漢字辞典オンライン', url: `https://kanji.jitenon.jp/cat/${r.jitenon}` });
  links.push(
    { name: 'Wikipedia（日本語）', url: `https://ja.wikipedia.org/wiki/${encodeURIComponent(`${r.ch}部`)}` },
    { name: 'Wikipedia (English)', url: `https://en.wikipedia.org/wiki/Radical_${rad.n}` },
    { name: 'Wiktionary', url: `https://en.wiktionary.org/wiki/${encodeURIComponent(rad.shape)}` }
  );
  return links;
}

// What the lookup links under the breakdown are about: the component chosen in it, or
// the kanji's 部首 when none is (or the chosen one is the 部首).
//   → { kind: 'radical', n, shape, ja, links }   a radical, in the shape chosen (口, 氵)
//   | { kind: 'component', shape, ja?, links }    a kanji (五: the kanji dictionaries and
//                                                Wiktionary) or another shape (Wiktionary;
//                                                a stand-in by the shape it means, 个 → 𠆢)
//   | null                                       nothing to look up
export function lookupTarget(table, components, rad, chosen) {
  if (!table) return null;
  const wiktionary = (ch) => ({ name: 'Wiktionary', url: `https://en.wiktionary.org/wiki/${encodeURIComponent(ch)}` });
  if (!chosen || isRadicalComponent(rad, chosen)) {
    return rad ? { kind: 'radical', n: rad.n, shape: rad.shape, ja: rad.ja, links: radicalLinks(table, rad) } : null;
  }
  const info = componentInfo(table, components, chosen);
  if (info.n) return { kind: 'radical', n: info.n, shape: chosen, ja: info.ja, links: radicalLinks(table, { n: info.n, shape: chosen }) };
  const own = table.components?.[chosen];
  if (own) return { kind: 'component', shape: chosen, ja: own.ja, links: [wiktionary(own.shape || chosen)] };
  const links = isKanji(chosen) ? [...dictionaryLinks(chosen, 'kanji'), wiktionary(chosen)] : [wiktionary(chosen)];
  return { kind: 'component', shape: chosen, ja: info.ja, links };
}

// KANJIDIC2 grade → label. 1–6: taught in that year of primary school; 8: the rest of
// the jōyō kanji; 9–10: jinmeiyō (names).
export function gradeLabel(g) {
  if (g >= 1 && g <= 6) return { ja: `小学${g}年`, en: `grade ${g}` };
  if (g === 8) return { ja: '常用（中学以降）', en: 'jōyō, secondary school' };
  if (g === 9 || g === 10) return { ja: '人名用', en: 'jinmeiyō (names)' };
  return null;
}

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------

let basics = null; // Promise<{ table, parts, components, files } | null>
let basicsValue; // the resolved value, for synchronous reads (undefined until loaded)
const shards = new Map(); // shard name → Promise<object>
let warned = false;

async function getJson(name) {
  const res = await fetch(dataFile(name));
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`kanji data ${name}: HTTP ${res.status}`);
  return res.json();
}

// { table, parts, components, files }, or null when the data isn't installed. files: the
// detail files that exist (meta.json; null for data built before it listed them). Rejects
// on a network failure (e.g. offline before it was ever loaded); the next call retries.
export function loadBasics() {
  if (!basics) {
    basics = Promise.all([getJson('radicals.json'), getJson('parts.json'), getJson('components.json'), getJson('meta.json')])
      .then(([table, parts, components, meta]) => {
        if (!table || !parts || !components) {
          if (!warned) console.info('[kanji] breakdown data is not installed (site/kanji/; see `kanjinexus kanji build`)');
          warned = true;
          return (basicsValue = null);
        }
        return (basicsValue = { table, parts, components, files: Array.isArray(meta?.files) ? new Set(meta.files) : null });
      })
      .catch((err) => {
        basics = null;
        throw err;
      });
  }
  return basics;
}

// Synchronous view of loadBasics(): the data, null if not installed, undefined if not loaded yet.
export const cachedBasics = () => basicsValue;

// The detail file a character's entry would be in: one per block of 256 code points.
export const detailFile = (ch) => `${(ch.codePointAt(0) >> 8).toString(16)}.json`;
// Whether that file exists, by the data's own list (`files`); no list: assume it does.
export const hasDetailFile = (basics, ch) => !basics?.files || basics.files.has(detailFile(ch));
const shardValues = new Map(); // shard name → object, once loaded

// Detail entry of a kanji ({ r, f?, p?, s?, g?, q?, m? }), or null if there is none.
// Nothing is fetched when the data isn't installed or has no file for it (々, kana).
export async function loadDetail(ch) {
  const b = await loadBasics();
  if (!b || !hasDetailFile(b, ch)) return null;
  const name = detailFile(ch);
  if (!shards.has(name)) {
    shards.set(
      name,
      getJson(name)
        .then((shard) => {
          shardValues.set(name, shard || {});
          return shard || {};
        })
        .catch((err) => {
          shards.delete(name);
          throw err;
        })
    );
  }
  return (await shards.get(name))[ch] || null;
}

// Synchronous view of loadDetail(): the entry, null if none, undefined if not loaded yet.
export function cachedDetail(ch) {
  if (basicsValue === null || (basicsValue && !hasDetailFile(basicsValue, ch))) return null;
  const shard = shardValues.get(detailFile(ch));
  return shard ? shard[ch] || null : undefined;
}
