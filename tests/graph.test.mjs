// The derived graph (site/js/core/graph.js): ids, parents and children, links with both
// ends, and clusters of kanji joined by shared words.
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyDoc } from '../site/js/core/schema.js';
import { addWord, addKanji, setLink } from '../site/js/core/ops.js';
import { buildGraph, kanjiId, wordId, kindOf, keyOf } from '../site/js/core/graph.js';

test('ids say what they are', () => {
  assert.equal(kanjiId('学'), 'k:学');
  assert.equal(wordId('学校'), 'w:学校');
  assert.equal(kindOf('k:学'), 'kanji');
  assert.equal(kindOf('w:学校'), 'word');
  assert.equal(kindOf('x:1'), null);
  assert.equal(keyOf('w:学校'), '学校');
});

test('buildGraph wires words to their kanji and keeps only links with both ends', () => {
  const doc = emptyDoc();
  addWord(doc, '学校', { reading: 'がっこう' });
  addWord(doc, '学生', {});
  addWord(doc, 'すごい', {});
  setLink(doc, '学校', '学生', 'related');
  doc.links.push(['学校', '幽霊', 'related']);
  doc.layout.kanji['学'] = [10, 20];
  const g = buildGraph(doc);
  assert.deepEqual(g.parents.get('w:学校'), ['k:学', 'k:校']);
  assert.deepEqual(g.children.get('k:学'), ['w:学校', 'w:学生']);
  assert.deepEqual(g.parents.get('w:すごい'), []);
  assert.equal(g.links.length, 1);
  assert.deepEqual(g.linksOf.get('w:学生'), [{ id: 'w:学校', type: 'related' }]);
  assert.equal(g.node('k:学').x, 10);
  assert.equal(g.node('w:学校').x, null);
  assert.equal(g.node('w:無い'), null);
});

test('clusters group kanji that share words, largest first, and are cached', () => {
  const doc = emptyDoc();
  addWord(doc, '学校', {});
  addWord(doc, '校長', {});
  addWord(doc, '猫', {});
  addKanji(doc, '犬');
  const g = buildGraph(doc);
  const cs = g.clusters();
  assert.deepEqual(cs.map((c) => c.kanji.map((k) => k.label).sort().join('')), ['学校長', '猫', '犬']);
  assert.deepEqual(cs[0].words.map((w) => w.label).sort(), ['学校', '校長']);
  assert.equal(cs[2].words.length, 0);
  assert.equal(g.clusters(), cs);
});
