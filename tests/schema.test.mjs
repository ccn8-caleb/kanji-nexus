// The data model (site/js/core/schema.js): normalising anything bundle-shaped, and migrating
// the old v1 format (primaryNodes) with an id map for drill progress.
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyDoc, normalize, isLegacy, migrateLegacy, fromAny, orderPair, linkKey, cmpCodepoints } from '../site/js/core/schema.js';

test('normalize drops what it doesn\'t know and cleans what it keeps', () => {
  assert.deepEqual(normalize(null), emptyDoc());
  const doc = normalize({
    kanji: { ' 学 ': { on: ['ガク'], color: '#fff' }, '': {} },
    words: { 学校: { reading: ' がっこう ', tags: ['noun', 'suru', 'bogus'], examples: ['学校に行く'] } },
    links: [['学校', '学校'], ['学校', '学生', 'antonym'], ['学生', '学校', 'synonym'], 'junk', ['学校', '先生', 'weird']],
    layout: { kanji: { 学: [1.4, 2.6] }, words: { 学校: [3, 4, 1], bad: ['x', 1] } },
  });
  assert.deepEqual(doc.kanji['学'], { on: ['ガク'], kun: [], notes: '', color: '#fff' });
  assert.equal(doc.words['学校'].reading, 'がっこう');
  assert.deepEqual(doc.words['学校'].tags, ['suru']);
  assert.deepEqual(doc.words['学校'].examples, [{ ja: '学校に行く' }]);
  assert.equal(doc.links.length, 2);
  assert.equal(doc.links.find((l) => l.includes('先生'))[2], 'related');
  assert.deepEqual(doc.layout.kanji['学'], [1, 3]);
  assert.deepEqual(doc.layout.words['学校'], [3, 4, 1]);
  assert.equal(doc.layout.words.bad, undefined);
});

test('link pairs are stored in code point order', () => {
  assert.ok(cmpCodepoints('a', 'b') < 0);
  assert.deepEqual(orderPair('学生', '学校'), orderPair('学校', '学生'));
  assert.equal(linkKey('学生', '学校'), linkKey('学校', '学生'));
});

test('a v1 file migrates to the current format with an id map', () => {
  const legacy = {
    primaryNodes: [
      {
        id: 'p-gaku', label: '学', onyomi: 'ガク、カク', kunyomi: 'まな.ぶ', notes: '自動作成された親漢字', color: '#ff0000', x: 10.4, y: 20.6,
        connections: [
          { id: 's-gakkou', label: '学校', reading: 'がっこう', tags: ['suru', 'bogus'], notes: 'n', color: '#00ff00', x: 1, y: 2, linksTo: ['s-gakusei', { targetId: 's-daigaku', type: 'synonym' }, { targetId: 'p-gaku' }] },
          { id: 's-gakusei', label: '学生', reading: 'がくせい' },
          { id: 's-gakusei2', label: '学生', reading: 'がくしょう' },
          { refId: 'p-kou' },
          { id: 's-empty', label: '  ' },
        ],
      },
      { id: 'p-gaku2', label: '学' },
      { id: 'p-none', label: '' },
    ],
  };
  assert.ok(isLegacy(legacy));
  const { doc, idMap } = fromAny(legacy);
  assert.equal(idMap['p-gaku'], 'k:学');
  assert.equal(idMap['p-gaku2'], 'k:学');
  assert.equal(idMap['s-gakkou'], 'w:学校');
  assert.equal(idMap['s-gakusei2'], 'w:学生#がくしょう');
  assert.equal(doc.kanji['学'].notes, '');
  assert.equal(doc.kanji['学'].color, '#ff0000');
  assert.deepEqual(doc.layout.kanji['学'], [10, 21]);
  assert.deepEqual(doc.words['学校'].tags, ['suru']);
  assert.equal(doc.words['学校'].color, '#00ff00');
  assert.ok(doc.words['学生#がくしょう']);
  // Only word-to-word links whose both ends exist survive.
  assert.deepEqual(doc.links, [['学校', '学生', 'related']]);
});

test('fromAny passes a current bundle through normalize', () => {
  const r = fromAny({ words: { 本: { reading: 'ほん' } } });
  assert.equal(r.idMap, null);
  assert.equal(r.doc.words['本'].reading, 'ほん');
  assert.ok(!isLegacy(r.doc));
});
