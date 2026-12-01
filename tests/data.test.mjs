// The starter sample in site/data must be in canonical form: the app's serializer and the Go
// formatter (tools/kanjinexus fmt) produce identical bytes, so a diff only shows real changes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalize, fileText, bundleText, fromAny } from '../site/js/core/schema.js';
import { buildGraph } from '../site/js/core/graph.js';

const read = (name) => readFileSync(new URL(`../site/data/${name}.json`, import.meta.url), 'utf8');
const sections = ['kanji', 'words', 'links', 'layout'];
const raw = Object.fromEntries(sections.map((s) => [s, JSON.parse(read(s))]));
const doc = normalize(raw);

for (const s of sections) {
  test(`site/data/${s}.json is what the app would write`, () => {
    assert.equal(fileText(doc, s), read(s));
  });
}

test('a whole bundle round-trips through text', () => {
  const again = fromAny(JSON.parse(bundleText(doc)));
  assert.deepEqual(again.doc ?? again, doc);
});

test('every link in the sample has both ends', () => {
  const graph = buildGraph(doc);
  assert.equal(graph.links.length, doc.links.length);
});
