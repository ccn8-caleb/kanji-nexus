// Kanji breakdown (site/js/core/kanji-info.js): naming the 部首 by shape and position,
// naming components, and finding the kanji that share one. Uses the real radical table
// (tools/kanjinexus/radicals.json, which the build copies to site/kanji/) and small
// hand-written parts/detail entries in the build's format.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  radicalInfo, componentInfo, componentsOf, isRadicalComponent, kanjiWith, componentIndex, gradeLabel, glyph, radicalLinks, lookupTarget, detailFile, hasDetailFile,
  sharedComponents, componentCard, radicalLine, COMPONENT_PREFIX,
} from '../site/js/core/kanji-info.js';

const table = JSON.parse(readFileSync(new URL('../tools/kanjinexus/radicals.json', import.meta.url), 'utf8'));
const parts = { 語: '口五言', 話: '口舌言', 海: '乞氵毋母', 漢: '二口大氵艹', 初: '刀衤', 明: '日月', 中: '丨口', 一: '' };
const components = { 口: [3], 五: [4, 'five'], 言: [7], 舌: [6, 'tongue'], 氵: [3], 艹: [3], 二: [2], 大: [3], 日: [4], 月: [4], 刀: [2], 衤: [5], 毋: [4, 'mother'], 母: [5, 'mother'], 乞: [2, 'beg'], 个: [2, 'individual'], 丨: [1] };

test('the radical is named by its shape first, then its position, then itself', () => {
  assert.equal(radicalInfo(table, { r: 149, f: '言', p: 'left' }).ja, 'ごんべん'); // 語
  assert.equal(radicalInfo(table, { r: 149, f: '言', p: 'bottom' }).ja, 'げん'); // 警
  assert.equal(radicalInfo(table, { r: 85, f: '氵', p: 'left' }).ja, 'さんずい'); // 海
  assert.equal(radicalInfo(table, { r: 85, f: '水', p: 'bottom' }).ja, 'みず'); // 泉
  assert.equal(radicalInfo(table, { r: 18, f: '刀', p: 'right' }).ja, 'かたな'); // 初: not りっとう
  assert.equal(radicalInfo(table, { r: 130, f: '月', p: 'bottom' }).ja, 'にくづき'); // 育
  assert.equal(radicalInfo(table, { r: 96, f: '王', p: 'left' }).ja, 'おうへん'); // 球
  assert.equal(radicalInfo(table, { r: 9, f: '人', p: 'top' }).ja, 'ひとやね'); // 会
});

test('without KanjiVG data the radical keeps its own name and shape', () => {
  const rad = radicalInfo(table, { r: 85 });
  assert.deepEqual(rad, { n: 85, ch: '水', shape: '水', ja: 'みず', en: 'water', pos: null });
  assert.equal(radicalInfo(table, { r: 85, f: '水', p: '' }).pos, ''); // 水 itself
  assert.equal(radicalInfo(table, null), null);
  assert.equal(radicalInfo(table, { r: 999 }), null);
});

test('components are named as radicals, else by their own meaning', () => {
  assert.deepEqual(componentInfo(table, components, '氵'), { ch: '氵', strokes: 3, ja: 'さんずい', en: 'water', n: 85 });
  assert.deepEqual(componentInfo(table, components, '言'), { ch: '言', strokes: 7, ja: 'げん', en: 'speech', n: 149 });
  assert.equal(componentInfo(table, components, '月').ja, 'つき'); // the radical 月, not 肉's にくづき
  assert.deepEqual(componentInfo(table, components, '五'), { ch: '五', strokes: 4, ja: undefined, en: 'five', n: undefined });
  assert.equal(componentInfo(table, components, '母').en, 'mother'); // 毋's other spelling: its own meaning
  assert.equal(componentInfo(table, components, '乞').en, 'top of 毎 and 気'); // a stand-in, not "beg"
  assert.equal(componentInfo(table, components, '个').ja, 'ひとやね');
});

test('components are listed one character each, astral ones whole', () => {
  assert.deepEqual(componentsOf(parts, '海'), ['乞', '氵', '毋', '母']);
  assert.deepEqual(componentsOf({ 㐮: '𠆢衣' }, '㐮'), ['𠆢', '衣']);
  assert.deepEqual(componentsOf(parts, '無い'), []);
  assert.deepEqual(componentsOf(null, '海'), []);
});

test('the radical is marked among the components', () => {
  const rad = radicalInfo(table, { r: 85, f: '氵', p: 'left' });
  assert.ok(isRadicalComponent(rad, '氵'));
  assert.ok(isRadicalComponent(rad, '水'));
  assert.ok(!isRadicalComponent(rad, '毋'));
  assert.ok(!isRadicalComponent(null, '氵'));
});

test('kanji sharing a component, and the most shared components', () => {
  const labels = ['語', '話', '海', '漢', '初', '明', '中'];
  assert.deepEqual(kanjiWith(parts, labels, '言'), ['語', '話']);
  assert.deepEqual(kanjiWith(parts, labels, '氵'), ['海', '漢']);
  assert.deepEqual(kanjiWith(parts, labels, '龍'), []);
  const idx = componentIndex(parts, components, labels);
  assert.deepEqual(idx.get('口'), ['語', '話', '漢', '中']);
  assert.deepEqual(idx.get('刀'), ['初']);
  assert.ok(!idx.has('丨')); // single strokes are in nearly everything
  assert.ok(componentIndex(parts, components, labels, { minStrokes: 1 }).has('丨'));
  assert.ok(!componentIndex(parts, components, labels, { minStrokes: 3 }).has('二'));
});

test('shapes most fonts lack are drawn with a common equivalent, but stay distinct', () => {
  assert.equal(glyph(table, '⻏'), '阝');
  assert.equal(glyph(table, '⻖'), '阝');
  assert.equal(glyph(table, '⻌'), '辶');
  assert.equal(glyph(table, '氵'), '氵');
  assert.equal(radicalInfo(table, { r: 163, f: '⻏', p: 'right' }).ja, 'おおざと'); // 部
  assert.equal(radicalInfo(table, { r: 170, f: '⻖', p: 'left' }).ja, 'こざとへん'); // 院
  assert.notEqual(componentInfo(table, {}, '⻏').ja, componentInfo(table, {}, '⻖').ja);
});

test('radical links: its dictionary page, both Wikipedias, and Wiktionary for its shape here', () => {
  const links = radicalLinks(table, radicalInfo(table, { r: 85, f: '氵', p: 'left' }));
  assert.deepEqual(links.map((l) => l.url), [
    'https://kanji.jitenon.jp/cat/bushu04007',
    `https://ja.wikipedia.org/wiki/${encodeURIComponent('水部')}`,
    'https://en.wikipedia.org/wiki/Radical_85',
    `https://en.wiktionary.org/wiki/${encodeURIComponent('氵')}`,
  ]);
  assert.deepEqual(radicalLinks(table, null), []);
  // Every radical has a 漢字辞典オンライン page (夂 and 夊 share one there).
  assert.ok(table.radicals.every((r) => /^bushu\d{5}$/.test(r.jitenon)));
  assert.equal(table.radicals[33].jitenon, table.radicals[34].jitenon);
});

test('lookup links follow the chosen component, and the 部首 when none is chosen', () => {
  const rad = radicalInfo(table, { r: 149, f: '言', p: 'left' }); // 語
  const urls = (x) => x.links.map((l) => l.url);
  // Nothing chosen, or the 部首 itself: the 部首's links.
  for (const chosen of [null, '言']) {
    const x = lookupTarget(table, components, rad, chosen);
    assert.deepEqual([x.kind, x.n, x.shape, x.ja], ['radical', 149, '言', 'ごんべん']);
    assert.deepEqual(urls(x), urls({ links: radicalLinks(table, rad) }));
  }
  // A component that is a radical: that radical's links, in its shape here.
  const mouth = lookupTarget(table, components, rad, '口');
  assert.deepEqual([mouth.kind, mouth.n, mouth.shape], ['radical', 30, '口']);
  assert.ok(urls(mouth).includes('https://en.wikipedia.org/wiki/Radical_30'));
  const water = lookupTarget(table, components, radicalInfo(table, { r: 140, f: '艹', p: 'top' }), '氵'); // 漢
  assert.deepEqual([water.n, water.ja], [85, 'さんずい']);
  assert.ok(urls(water).includes(`https://en.wiktionary.org/wiki/${encodeURIComponent('氵')}`));
  // A component that is a kanji: the kanji dictionaries and Wiktionary.
  const five = lookupTarget(table, components, rad, '五');
  assert.equal(five.kind, 'component');
  assert.ok(five.links.some((l) => l.name === '漢字ペディア' && l.url.includes(encodeURIComponent('五'))));
  assert.equal(five.links.at(-1).url, `https://en.wiktionary.org/wiki/${encodeURIComponent('五')}`);
  // A stand-in: Wiktionary for the shape it means.
  const hito = lookupTarget(table, components, rad, '个');
  assert.deepEqual([hito.kind, hito.ja], ['component', 'ひとやね']);
  assert.deepEqual(urls(hito), [`https://en.wiktionary.org/wiki/${encodeURIComponent('𠆢')}`]);
  // Another shape (katakana in KRADFILE): Wiktionary.
  assert.deepEqual(urls(lookupTarget(table, components, rad, 'マ')), [`https://en.wiktionary.org/wiki/${encodeURIComponent('マ')}`]);
  // No 部首 known and nothing chosen; no data.
  assert.equal(lookupTarget(table, components, null, null), null);
  assert.equal(lookupTarget(null, components, rad, '口'), null);
});

test('detail files: one per block of 256 code points, and only those the data lists', () => {
  assert.equal(detailFile('海'), '6d.json');
  assert.equal(detailFile('々'), '30.json');
  assert.equal(detailFile('𠆢'), '201.json');
  const basics = { files: new Set(['4e.json', '6d.json']) };
  assert.ok(hasDetailFile(basics, '海'));
  assert.ok(!hasDetailFile(basics, '々')); // written with kanji, but no entry in its block
  // Data built before the list: every file is assumed to be there.
  assert.ok(hasDetailFile({ files: null }, '々'));
});

test('grades', () => {
  assert.deepEqual(gradeLabel(2), { ja: '小学2年', en: 'grade 2' });
  assert.equal(gradeLabel(8).en, 'jōyō, secondary school');
  assert.equal(gradeLabel(9).ja, '人名用');
  assert.equal(gradeLabel(undefined), null);
});

test('component cards: components two or more kanji share, most shared first', () => {
  const labels = ['語', '話', '海', '漢', '初', '明', '中', '語'];
  const shared = sharedComponents(parts, components, labels);
  assert.deepEqual(shared.map((c) => c.ch), ['口', '氵', '言']); // 口 in four; 氵, 言 in two (by code point)
  assert.deepEqual(shared[0].kanji, ['語', '話', '漢', '中']); // the repeated 語 counts once
  assert.deepEqual(sharedComponents(parts, components, labels, { min: 3 }).map((c) => c.ch), ['口']);
  // A kanji isn't a component of itself: 門 needs two other kanji.
  const gates = { 門: '門', 開: '一廾門', 閉: '一亅才門' };
  assert.deepEqual(sharedComponents(gates, { 門: [8] }, ['門', '開']), []);
  assert.deepEqual(sharedComponents(gates, { 門: [8] }, ['門', '開', '閉']), [{ ch: '門', kanji: ['開', '閉'] }]);
  assert.deepEqual(sharedComponents(null, components, labels), []);
});

test('a component card shows the shape, its name and the kanji containing it', () => {
  const card = componentCard(table, components, { ch: '氵', kanji: ['海', '漢'] });
  assert.deepEqual(card, { id: 'c:氵', kind: 'component', ch: '氵', label: '氵', name: 'さんずい', meaning: 'water', n: 85, strokes: 3, kanji: ['海', '漢'] });
  assert.ok(card.id.startsWith(COMPONENT_PREFIX));
  const five = componentCard(table, components, { ch: '五', kanji: ['語'] });
  assert.equal(five.name, '');
  assert.equal(five.meaning, 'five');
  assert.equal(five.n, undefined);
  assert.equal(componentCard(table, {}, { ch: '⻏', kanji: [] }).label, '阝'); // drawn with a common glyph
});

test('the 部首 line names the radical and where it sits', () => {
  assert.deepEqual(radicalLine(table, { r: 85, f: '氵', p: 'left' }), { shape: '氵', ja: 'さんずい', en: 'water', n: 85, pos: { ja: '偏（へん）', en: 'left side' } });
  assert.deepEqual(radicalLine(table, { r: 85, f: '水', p: '' }).pos, { ja: 'この字自体', en: 'the whole kanji' });
  assert.equal(radicalLine(table, { r: 85 }).pos, null); // no KanjiVG data
  assert.equal(radicalLine(table, { r: 85, p: 'diagonal' }).pos, null); // a position it doesn't name
  assert.equal(radicalLine(table, { r: 163, f: '⻏', p: 'right' }).shape, '阝');
  assert.equal(radicalLine(table, null), null);
});
