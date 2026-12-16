// Map clean-up, the pure part (site/js/cleanup/scan.js): what the check suggests, where
// kanji readings come from (KANJIDIC2 or the map's words), what it reports it couldn't
// look at, and what apply() changes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyDoc } from '../site/js/core/schema.js';
import { addKanji, addWord } from '../site/js/core/ops.js';
import { scan, apply } from '../site/js/cleanup/scan.js';

const meaningText = (e) => e.m?.join('; ') || '';
const tagsFor = () => [];
const dict = (entries) => async (word) => entries[word] || [];
const KANJIDIC = { 学: { o: ['ガク'], k: ['まな.ぶ'] }, 海: { o: ['カイ'], k: ['うみ'] } };
const kanjiInfo = async (ch) => KANJIDIC[ch] || null;

function mapDoc() {
  const doc = emptyDoc();
  addKanji(doc, '学', { on: [], kun: [] });
  addWord(doc, '学校', { reading: 'がっこう', meaning: 'school' });
  addWord(doc, '学ぶ', { reading: 'まなぶ', meaning: 'to learn' });
  addKanji(doc, '海', { on: [], kun: [] }); // no words: KANJIDIC2 only
  addKanji(doc, '人', { on: ['ジン'], kun: ['ひと'] }); // has readings: left alone
  return doc;
}

test('kanji without readings get KANJIDIC2 first, the words as a choice, checked only from KANJIDIC2', async () => {
  const { groups, kanjiData, unchecked } = await scan(mapDoc(), { lookup: dict({}), meaningText, tagsFor, kanjiInfo });
  assert.equal(kanjiData, true);
  assert.deepEqual(unchecked, { words: 0, kanji: 0 });
  const by = Object.fromEntries(groups.kanjiReadings.map((it) => [it.ch, it]));
  // 校 came with 学校 and has no KANJIDIC2 entry here: the words' guess only, unchecked.
  assert.deepEqual(Object.keys(by).sort(), ['学', '校', '海'].sort());
  assert.equal(by['人'], undefined);
  assert.deepEqual(by['校'].choices.map((c) => c.source), ['words']);
  assert.equal(by['校'].checked, false);
  assert.deepEqual(by['学'].choices.map((c) => c.source), ['kanjidic', 'words']);
  assert.deepEqual(by['学'].choices[0], { source: 'kanjidic', on: ['ガク'], kun: ['まな.ぶ'] });
  assert.deepEqual(by['学'].choices[1].kun, ['まなぶ']);
  assert.equal(by['学'].checked, true);
  assert.deepEqual(by['海'].choices, [{ source: 'kanjidic', on: ['カイ'], kun: ['うみ'] }]);
});

test('without the kanji data, kanji readings are only guessed from the words, and not checked', async () => {
  const { groups, kanjiData } = await scan(mapDoc(), { lookup: dict({}), meaningText, tagsFor });
  assert.equal(kanjiData, false);
  const gaku = groups.kanjiReadings.find((it) => it.ch === '学');
  assert.deepEqual(gaku.choices.map((c) => c.source), ['words']);
  assert.equal(gaku.checked, false);
  assert.equal(groups.kanjiReadings.find((it) => it.ch === '海'), undefined); // no words, no data
});

test("the words' guess isn't offered again when it is the same as KANJIDIC2's", async () => {
  const doc = emptyDoc();
  addKanji(doc, '学', { on: [], kun: [] });
  addWord(doc, '学ぶ', { reading: 'まなぶ', meaning: 'to learn' }); // guess: kun まなぶ
  const { groups } = await scan(doc, { lookup: dict({}), meaningText, tagsFor, kanjiInfo: async () => ({ k: ['まな.ぶ'] }) });
  const gaku = groups.kanjiReadings.find((it) => it.ch === '学');
  assert.deepEqual(gaku.choices, [{ source: 'kanjidic', on: [], kun: ['まな.ぶ'] }]);
});

test('words and kanji that could not be looked up are counted, not dropped silently', async () => {
  const doc = mapDoc();
  addWord(doc, '海外', {}); // empty reading and meaning: needs the dictionary
  const offline = async () => {
    throw new Error('offline');
  };
  const r = await scan(doc, { lookup: offline, meaningText, tagsFor, kanjiInfo: offline });
  assert.equal(r.dictionary, true);
  assert.equal(r.kanjiData, true);
  assert.equal(r.unchecked.words, 1);
  assert.equal(r.unchecked.kanji, 4); // 学, 校, 海 and 外 (校 and 外 created with their words)
  assert.deepEqual(r.groups.fill, []);
  // The words' guess still stands for 学.
  assert.deepEqual(r.groups.kanjiReadings.find((it) => it.ch === '学').choices.map((c) => c.source), ['words']);
});

test("a missing dictionary is reported as missing, and fills come from it when it's there", async () => {
  const doc = mapDoc();
  addWord(doc, '海外', {});
  const none = await scan(doc, { lookup: async () => null, meaningText, tagsFor, kanjiInfo });
  assert.equal(none.dictionary, false);
  assert.equal(none.unchecked.words, 0);
  const found = await scan(doc, { lookup: dict({ 海外: [{ r: ['かいがい'], m: ['abroad'] }] }), meaningText, tagsFor, kanjiInfo });
  assert.deepEqual(found.groups.fill.map((it) => [it.key, it.choices[0].reading, it.choices[0].meaning]), [['海外', 'かいがい', 'abroad']]);
});

test('apply writes the chosen readings into empty kanji only', async () => {
  const doc = mapDoc();
  const result = await scan(doc, { lookup: dict({}), meaningText, tagsFor, kanjiInfo });
  const gaku = result.groups.kanjiReadings.find((it) => it.ch === '学');
  gaku.choice = 1; // the words' guess
  const { counts } = apply(doc, result, new Set(result.groups.kanjiReadings.map((it) => it.id)));
  assert.equal(counts.kanjiReadings, result.groups.kanjiReadings.length);
  assert.deepEqual(doc.kanji['学'].kun, ['まなぶ']);
  assert.deepEqual(doc.kanji['海'], { ...doc.kanji['海'], on: ['カイ'], kun: ['うみ'] });
  assert.deepEqual(doc.kanji['人'].on, ['ジン']);
  // A second apply changes nothing: the kanji have readings now.
  assert.equal(apply(doc, result, new Set(result.groups.kanjiReadings.map((it) => it.id))).counts.kanjiReadings, 0);
  // The stored arrays are copies, not the suggestion's own.
  result.groups.kanjiReadings.find((it) => it.ch === '海').choices[0].on.push('X');
  assert.deepEqual(doc.kanji['海'].on, ['カイ']);
});

test('the other groups: sentences, kanji read in katakana, readings that do not fit, and their fixes', async () => {
  const doc = emptyDoc();
  addWord(doc, '構造', { reading: 'こうぞう', meaning: 'structure' });
  addWord(doc, '借', { reading: 'シャク', meaning: 'borrow' });
  addWord(doc, '借りる', { reading: 'かりるにをりるる', meaning: 'to borrow' }); // a conjugation table pasted in
  addWord(doc, '会議', { reading: 'かいぎ' }); // empty meaning: filled, the entry read かいぎ first
  addWord(doc, 'この構造は複雑です。', { reading: '', meaning: 'This structure is complex.' });
  const lookup = dict({ 会議: [{ r: ['かいぎ'], m: ['meeting'] }, { r: ['えぎ'], m: ['other'] }] });
  const result = await scan(doc, { lookup, meaningText, tagsFor, kanjiInfo });
  const g = result.groups;
  assert.deepEqual(g.sentences.map((it) => [it.ja, it.targets]), [['この構造は複雑です。', ['構造']]]);
  assert.deepEqual(g.kanjiWords.map((it) => [it.ch, it.on, it.exists]), [['借', 'シャク', true]]);
  assert.deepEqual(g.readings.map((it) => [it.key, it.to, it.source]), [['借りる', 'かりる', 'trim']]);
  assert.deepEqual(g.fill.map((it) => [it.key, it.choices.map((c) => c.meaning)]), [['会議', ['meeting', 'other']]]);

  const all = new Set(Object.values(g).flatMap((items) => items.map((it) => it.id)));
  const { counts, removed } = apply(doc, result, all);
  assert.equal(counts.sentences, 1);
  assert.equal(counts.examples, 1);
  assert.equal(counts.kanjiWords, 1);
  assert.equal(counts.readings, 1);
  assert.equal(counts.fill, 1);
  assert.deepEqual(removed.sort(), ['この構造は複雑です。', '借'].sort());
  assert.equal(doc.words['構造'].examples.length, 1);
  assert.deepEqual(doc.kanji['借'].on, ['シャク']);
  assert.equal(doc.kanji['借'].notes, 'borrow');
  assert.equal(doc.words['借りる'].reading, 'かりる');
  assert.equal(doc.words['会議'].meaning, 'meeting');
});
