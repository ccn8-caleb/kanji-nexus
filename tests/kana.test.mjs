// Reading fields: romaji typed on any keyboard becomes kana.
import test from 'node:test';
import assert from 'node:assert/strict';
import { romajiToHiragana, formatReading } from '../site/js/c8/japanese/kana.js';
import { stripHtml, parseFurigana, hasFurigana } from '../site/js/import/anki-parse.js';

test('romaji to hiragana, including small tsu and a final n', () => {
  assert.equal(romajiToHiragana('kanji'), 'かんじ');
  assert.equal(romajiToHiragana('kka'), 'っか');
  assert.equal(romajiToHiragana('kanjin', { flush: true }), 'かんじん');
});

test('katakana readings for on-yomi', () => {
  assert.match(formatReading('kou', { script: 'katakana' }), /^コウ/);
});

test('Anki fields: HTML stripped, furigana read', () => {
  assert.equal(stripHtml('<b>a</b>&amp;b'), 'a&b');
  assert.ok(hasFurigana('漢字[かんじ]'));
  assert.deepEqual(parseFurigana('漢字[かんじ]'), { base: '漢字', reading: 'かんじ' });
});
