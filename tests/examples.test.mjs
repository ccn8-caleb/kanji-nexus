// Example sentences on words (site/js/core/examples.js): cleanup, highlighting, adding,
// matching a sentence to the doc's words, and telling a sentence from a word.
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyDoc } from '../site/js/core/schema.js';
import { addWord } from '../site/js/core/ops.js';
import { normalizeExamples, highlightHtml, examplesHtml, addExample, wordsInSentence, looksLikeSentence } from '../site/js/core/examples.js';

test('normalizeExamples cleans, dedupes and caps the list', () => {
  assert.deepEqual(normalizeExamples(null), []);
  assert.deepEqual(normalizeExamples(['  学校に行く ', { ja: '学校に行く' }, { ja: '' }, { ja: '本を読む', reading: ' ほんをよむ ', en: ' I read. ' }]), [
    { ja: '学校に行く' },
    { ja: '本を読む', reading: 'ほんをよむ', en: 'I read.' },
  ]);
  assert.equal(normalizeExamples(Array.from({ length: 12 }, (_, i) => `文${i}`)).length, 8);
});

test('highlightHtml marks the word, or its stem when conjugated, and escapes the rest', () => {
  assert.equal(highlightHtml('学校に行く', '学校'), '<mark>学校</mark>に行く');
  assert.equal(highlightHtml('パンを食べた', '食べる'), 'パンを<mark>食べ</mark>た');
  assert.equal(highlightHtml('<b>本</b>', '猫'), '&lt;b&gt;本&lt;/b&gt;');
  assert.equal(highlightHtml('高かった', '高い'), '高かった'); // a one-kanji stem is too short to trust
  assert.equal(highlightHtml('本', ''), '本');
});

test('examplesHtml lists up to the limit, with reading and translation when present', () => {
  assert.equal(examplesHtml([], '本'), '');
  const html = examplesHtml([{ ja: '本を読む', reading: 'ほんをよむ', en: 'read a book' }, { ja: '本が好き' }, { ja: '本屋' }, { ja: '本棚' }], '本', { limit: 2 });
  assert.equal((html.match(/<li /g) || []).length, 2);
  assert.match(html, /<mark>本<\/mark>を読む/);
  assert.match(html, /example-reading" lang="ja">ほんをよむ/);
  assert.match(html, /example-en" lang="en">read a book/);
  assert.doesNotMatch(html, /本屋/);
});

test('addExample adds once, to a word that exists, up to the cap', () => {
  const doc = emptyDoc();
  addWord(doc, '学校', {});
  assert.equal(addExample(doc, '学校', { ja: ' 学校に行く ', en: 'go' }), true);
  assert.deepEqual(doc.words['学校'].examples, [{ ja: '学校に行く', en: 'go' }]);
  assert.equal(addExample(doc, '学校', { ja: '学校に行く' }), false);
  assert.equal(addExample(doc, '猫', { ja: '猫がいる' }), false);
  assert.equal(addExample(doc, '学校', {}), false);
  for (let i = 0; i < 10; i++) addExample(doc, '学校', { ja: `学校${i}` });
  assert.equal(doc.words['学校'].examples.length, 8);
});

test('wordsInSentence finds the longest words in a sentence and skips kana-only words', () => {
  const doc = emptyDoc();
  for (const w of ['日本', '日本人', '先生', '食べる', 'すごい', '猫']) addWord(doc, w, {});
  assert.deepEqual(wordsInSentence(doc, '先生は日本人です。すごい'), ['日本人', '先生']);
  assert.deepEqual(wordsInSentence(doc, '先生が食べた', { limit: 1 }), ['食べる']);
  assert.deepEqual(wordsInSentence(doc, '日本'), []); // the word itself isn't its own example
});

test('looksLikeSentence tells sentences from words', () => {
  assert.equal(looksLikeSentence('学校に行く。'), true);
  assert.equal(looksLikeSentence('山下先生は日本人で'), true);
  assert.equal(looksLikeSentence('先生は日本', 'The teacher is Japan.'), true);
  assert.equal(looksLikeSentence('先生は日本', 'teacher'), false);
  assert.equal(looksLikeSentence('日本人'), false);
});
