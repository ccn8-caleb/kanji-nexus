// The Anki import's pure part: field cleanup, text exports, field guessing, notes → entries,
// Anki scheduling → drill progress, and entries → doc.
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyDoc } from '../site/js/core/schema.js';
import {
  stripHtml, hasFurigana, parseFurigana, pickReading, parseText,
  guessMapping, noteToEntry, schedToSrs, applyEntries,
} from '../site/js/import/anki-parse.js';

test('stripHtml drops tags, sound refs and entities, and keeps line breaks', () => {
  assert.equal(stripHtml('<b>食べる</b>[sound:taberu.mp3]'), '食べる');
  assert.equal(stripHtml('to eat<br>to live on</div>x'), 'to eat\nto live on\nx');
  assert.equal(stripHtml('a&nbsp;&amp;&lt;b&gt; &#39;q&#39; &#x6F22;&#23383;'), "a &<b> 'q' 漢字");
  assert.equal(stripHtml('&unknown; keeps'), '&unknown; keeps');
  assert.equal(stripHtml(null), '');
});

test('furigana syntax splits into base and reading', () => {
  assert.ok(hasFurigana('日本[にほん]'));
  assert.ok(!hasFurigana('[sound] plain'));
  assert.deepEqual(parseFurigana('日本[にほん] 語[ご]'), { base: '日本語', reading: 'にほんご' });
  assert.deepEqual(parseFurigana('食[た]べる'), { base: '食べる', reading: 'たべる' });
  assert.deepEqual(parseFurigana('日本[にほん;k2]'), { base: '日本', reading: 'にほん' });
  // Kana in front of the kanji is kept when the reading doesn't start with it.
  assert.deepEqual(parseFurigana('これは学生[がくせい]'), { base: 'これは学生', reading: 'これはがくせい' });
  assert.deepEqual(parseFurigana('お茶[おちゃ]'), { base: 'お茶', reading: 'おちゃ' });
});

test('pickReading takes the reading that fits the spelling', () => {
  assert.equal(pickReading('借りる', ['かりるにをりるる', 'かりる']), 'かりる');
  assert.equal(pickReading('学校', ['ガッコウ']), 'ガッコウ');
  assert.equal(pickReading('借りる', ['かりるです']), 'かりる'); // a reading followed by junk
  assert.equal(pickReading('学校', ['school']), '');
});

test('parseText reads a tab export with Anki headers', () => {
  const src = '#separator:tab\n#html:false\n#tags column:3\n食べる\tto eat\tverb\n学校\tschool\tnoun\n';
  const s = parseText(src, 'deck.txt');
  assert.equal(s.format, 'text');
  assert.equal(s.html, false);
  assert.deepEqual(s.noteTypes[0].fields, ['Column 1', 'Column 2', 'Tags']);
  assert.equal(s.noteTypes[0].name, 'deck.txt');
  assert.deepEqual(s.notes.map((n) => n.flds), [['食べる', 'to eat', 'verb'], ['学校', 'school', 'noun']]);
});

test('parseText guesses the separator, takes a header row and handles quotes', () => {
  const src = 'Word,Meaning\n"学校","school, place"\n"引用","a ""quote""\nsecond line"\n\n';
  const s = parseText(src);
  assert.equal(s.html, true);
  assert.deepEqual(s.noteTypes[0].fields, ['Word', 'Meaning']);
  assert.deepEqual(s.notes[0].flds, ['学校', 'school, place']);
  assert.deepEqual(s.notes[1].flds, ['引用', 'a "quote"\nsecond line']);
});

test('parseText takes column names from #columns and a named separator', () => {
  const s = parseText('﻿#separator:Semicolon\n#columns:Expression;Reading;Meaning\n学校;がっこう;school\n');
  assert.deepEqual(s.noteTypes[0].fields, ['Expression', 'Reading', 'Meaning']);
  assert.deepEqual(s.notes[0].flds, ['学校', 'がっこう', 'school']);
});

const note = (flds, id = '1') => ({ id, mid: 'm', did: 'd', flds });
const type = (fields) => ({ id: 'm', name: 't', fields, count: 1 });

test('guessMapping finds named vocabulary fields and their sentence fields', () => {
  const t = type(['Vocabulary-Kanji', 'Vocabulary-Kana', 'Vocabulary-English', 'Sentence', 'Sentence-Kana', 'Sentence-English', 'Audio']);
  const notes = [note(['学校', 'がっこう', 'school', '学校に行く。', 'がっこうにいく。', 'I go to school.', '[sound:a.mp3]'])];
  const m = guessMapping(t, notes);
  assert.equal(m.mode, 'word');
  assert.equal(m.word, 0);
  assert.equal(m.reading, 1);
  assert.equal(m.meaning, 2);
  assert.equal(m.sentence, 3);
  assert.equal(m.sentenceReading, 4);
  assert.equal(m.sentenceMeaning, 5);
});

test('guessMapping spots a kanji deck and its on/kun fields', () => {
  const t = type(['Character', 'Onyomi', 'Kunyomi', 'Meaning']);
  const notes = [note(['学', 'ガク', 'まな.ぶ', 'study']), note(['校', 'コウ', '', 'school'], '2')];
  const m = guessMapping(t, notes);
  assert.equal(m.word, 0);
  assert.equal(m.on, 1);
  assert.equal(m.kun, 2);
  assert.equal(m.meaning, 3);
});

test('guessMapping falls back to what unnamed fields hold', () => {
  const t = type(['Column 1', 'Column 2', 'Column 3']);
  const notes = [note(['学校', 'がっこう', 'school']), note(['先生', 'せんせい', 'teacher'], '2')];
  const m = guessMapping(t, notes);
  assert.equal(m.word, 0);
  assert.equal(m.reading, 1);
  assert.equal(m.meaning, 2);
});

test('noteToEntry turns notes into words, kanji and sentences', () => {
  const m = { mode: 'word', word: 0, reading: 1, furigana: -1, meaning: 2, sentence: 3, sentenceReading: 4, sentenceMeaning: 5 };
  assert.deepEqual(noteToEntry(note(['<b>学校</b>', 'がっこう', 'school', '学校[がっこう]に行[い]く', '', 'I go to school']), m), {
    kind: 'word', label: '学校', reading: 'がっこう', meaning: 'school',
    example: { ja: '学校に行く', en: 'I go to school' },
  });
  // Reading from the word's own furigana; first of several spellings.
  assert.deepEqual(noteToEntry(note(['見[み]る、観る', '', 'to see', '', '', '']), m), { kind: 'word', label: '見る', reading: 'みる', meaning: 'to see' });
  // A kana word reads as itself.
  assert.equal(noteToEntry(note(['すごい', '', 'amazing', '', '', '']), m).reading, 'すごい');
  // One kanji with a katakana reading is a kanji card.
  assert.deepEqual(noteToEntry(note(['借', 'シャク', 'borrow', '', '', '']), m), { kind: 'kanji', ch: '借', on: ['シャク'], kun: [], meaning: 'borrow' });
  // A sentence in the word field becomes a sentence entry.
  assert.deepEqual(noteToEntry(note(['私は学生です。', 'わたしはがくせいです。', 'I am a student.', '', '', '']), m), {
    kind: 'sentence', ja: '私は学生です。', reading: 'わたしはがくせいです。', en: 'I am a student.',
  });
  // No Japanese → nothing.
  assert.equal(noteToEntry(note(['Welcome to the deck', '', '', '', '', '']), m), null);
});

test('noteToEntry in kanji mode reads on and kun lists', () => {
  const m = { mode: 'kanji', word: 0, on: 1, kun: 2, meaning: 3, reading: -1, furigana: -1 };
  assert.deepEqual(noteToEntry(note(['学', 'がく、ガク', 'まな.ぶ', 'study<br>learning']), m), {
    kind: 'kanji', ch: '学', on: ['ガク', 'ガク'], kun: ['まな.ぶ'], meaning: 'study; learning',
  });
  assert.equal(noteToEntry(note(['abc', '', '', '']), m), null);
});

test('schedToSrs maps Anki cards onto drill progress', () => {
  const crt = 1_700_000_000;
  const now = 1_800_000_000_000;
  assert.equal(schedToSrs(null, crt, now), null);
  assert.equal(schedToSrs({ type: 0 }, crt, now), null);
  assert.deepEqual(schedToSrs({ type: 2, due: 10, ivl: 7, factor: 2700, reps: 5, lapses: 1 }, crt, now), {
    reps: 5, interval: 7, ease: 2.7, lapses: 1, due: (crt + 10 * 86_400) * 1000,
  });
  // Ease is clamped; reps at least 2 for a review card.
  const r = schedToSrs({ type: 2, due: 1, ivl: 0, factor: 9000, reps: 0 }, crt, now);
  assert.equal(r.ease, 3.5);
  assert.equal(r.reps, 2);
  assert.equal(r.interval, 1);
  // Learning card in the intraday queue: due is a timestamp, capped at a day ahead.
  const l = schedToSrs({ type: 1, queue: 1, due: now / 1000 + 10 * 86_400, factor: 0 }, crt, now);
  assert.deepEqual(l, { reps: 0, interval: 0, ease: 2.5, lapses: 0, due: now + 86_400_000 });
});

test('applyEntries adds words, kanji, homographs and sentence examples', () => {
  const doc = emptyDoc();
  const { stats, ids } = applyEntries(doc, [
    { kind: 'word', label: '学校', reading: 'がっこう', meaning: 'school', example: { ja: '学校に行く' } },
    { kind: 'word', label: '学校', reading: 'がっこう', meaning: 'academy' },
    { kind: 'word', label: '生', reading: 'なま', meaning: 'raw' },
    { kind: 'word', label: '生', reading: 'せい', meaning: 'life' },
    { kind: 'kanji', ch: '学', on: ['ガク'], kun: [], meaning: 'study' },
    { kind: 'kanji', ch: '書', on: ['ショ'], kun: ['か.く'], meaning: 'write' },
    { kind: 'sentence', ja: '学校は大きい', reading: '', en: 'The school is big' },
    { kind: 'sentence', ja: 'ありがとう', reading: '', en: 'thanks' },
    null,
  ]);
  assert.deepEqual(ids, ['w:学校', 'w:学校', 'w:生', 'w:生#せい', 'k:学', 'k:書', null, null, null]);
  assert.equal(doc.words['学校'].meaning, 'school; academy');
  assert.equal(doc.kanji['学'].notes, 'study');
  assert.deepEqual(doc.kanji['書'].on, ['ショ']);
  assert.equal(stats.homographs, 1);
  assert.equal(stats.added, 4);
  assert.equal(stats.updated, 2);
  assert.equal(stats.sentences, 1);
  assert.equal(stats.sentencesUnmatched, 1);
  assert.deepEqual(doc.words['学校'].examples.map((e) => e.ja), ['学校に行く', '学校は大きい']);
});
