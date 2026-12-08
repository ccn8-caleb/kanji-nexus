// The kanji breakdown's HTML (core/breakdown-view.js), shared by the map inspector and
// the kanji pop-up: what it shows for a kanji, the chosen component's family, and the
// lookup links, which follow the chosen component. Clicks are checked by the browser
// tests (tests/browsers.json).
import './dom-stub.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { breakdownHtml, lookupLinksHtml, unavailableHtml, dictLinksHtml } = await import('../site/js/core/breakdown-view.js');

const table = JSON.parse(readFileSync(new URL('../tools/kanjinexus/radicals.json', import.meta.url), 'utf8'));
const basics = {
  table,
  parts: { 語: '口五言', 話: '口舌言', 計: '十言', 会: '个二厶', 海: '乞氵毋母' },
  components: { 口: [3], 五: [4, 'five'], 言: [7], 舌: [6, 'tongue'], 十: [2, 'ten'], 个: [2], 二: [2], 厶: [2] },
};
const go = { r: 149, f: '言', p: 'left', s: 14, g: 2, q: 301, m: ['word', 'speech', 'language'] }; // 語
const labels = ['語', '話', '計', '会'];
const chip = (l) => `<b data-kanji="${l}">${l}</b>`;
const opts = (component = null) => ({ label: '語', labels, component, familyChip: chip });
const count = (html, re) => (html.match(re) || []).length;

test('breakdown: the 部首 by its shape here, each component, the facts and meanings', () => {
  const html = breakdownHtml(basics, go, opts());
  assert.match(html, /class="bd-shape" data-component="言"/);
  assert.match(html, /ごんべん/);
  assert.equal(count(html, /class="comp-chip/g), 3);
  assert.match(html, /comp-chip is-radical" data-component="言"/); // 言 is the 部首
  assert.match(html, /<span class="comp-count">2<\/span>/); // 口 and 言: in 話 (and 計)
  assert.match(html, /14画/);
  assert.match(html, /word, speech, language/);
  assert.doesNotMatch(html, /bd-family/); // nothing chosen
});

test('breakdown: the chosen component lists the other kanji in this map with it', () => {
  const html = breakdownHtml(basics, go, opts('口'));
  assert.match(html, /comp-chip active" data-component="口"/);
  assert.match(html, /bd-family/);
  assert.deepEqual([...html.matchAll(/data-kanji="(.)"/g)].map((m) => m[1]), ['話']);
  // A component this kanji doesn't have shows no family.
  assert.doesNotMatch(breakdownHtml(basics, go, opts('氵')), /bd-family/);
});

test('breakdown: nothing without data, components alone without a detail entry', () => {
  assert.equal(breakdownHtml(null, go, opts()), '');
  assert.equal(breakdownHtml(basics, null, { ...opts(), label: '亜' }), ''); // neither
  const html = breakdownHtml(basics, null, opts());
  assert.doesNotMatch(html, /bd-radical/);
  assert.equal(count(html, /class="comp-chip/g), 3);
});

test('lookup links: the 部首 by default, the chosen component otherwise', () => {
  const radical = lookupLinksHtml(basics, go);
  assert.match(radical, /部首を調べる（言 ごんべん）/);
  assert.match(radical, /kanji\.jitenon\.jp\/cat\/bushu/);
  assert.equal(lookupLinksHtml(basics, go, '言'), radical);
  const mouth = lookupLinksHtml(basics, go, '口');
  assert.match(mouth, /部品を調べる（口 くち）/);
  assert.match(mouth, /Radical_30/);
  const five = lookupLinksHtml(basics, go, '五');
  assert.match(five, /部品を調べる（五）/);
  assert.match(five, /漢字ペディア/);
  assert.equal(lookupLinksHtml(null, go), '');
});

test('the offline note and dictionary links', () => {
  assert.match(unavailableHtml(), /bd-unavailable/);
  const html = dictLinksHtml([{ name: 'A&B', url: 'https://x.test/?a=1&b="2"' }]);
  assert.match(html, /A&amp;B/);
  assert.match(html, /href="https:\/\/x\.test\/\?a=1&amp;b=&quot;2&quot;"/);
});
