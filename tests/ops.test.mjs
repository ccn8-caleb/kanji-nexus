// Every data change goes through ops.js (via store.edit), so these are the app's editing rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyDoc, normalize } from '../site/js/core/schema.js';
import { addWord, renameWord, deleteWord, findLink, setLink, rescanAll, missingKanji } from '../site/js/core/ops.js';
import { buildGraph, wordId, kanjiId } from '../site/js/core/graph.js';

test('adding a word creates its kanji and links derivatives', () => {
  const doc = emptyDoc();
  addWord(doc, '構造', { reading: 'こうぞう', meaning: 'structure' });
  assert.deepEqual(Object.keys(doc.kanji), ['構', '造']);
  addWord(doc, '構造的', { reading: 'こうぞうてき' });
  assert.deepEqual(doc.links, [['構造', '構造的', 'derivative']]);
  assert.deepEqual(missingKanji(doc, '的確'), ['確']);
});

test('renaming a word carries its links, and a taken name is refused', () => {
  const doc = emptyDoc();
  addWord(doc, '構造', {});
  addWord(doc, '構造的', {});
  addWord(doc, '構成', {});
  assert.equal(renameWord(doc, '構造', '構成').ok, false);
  assert.equal(renameWord(doc, '構造', '組織').ok, true);
  assert.ok(findLink(doc, '組織', '構造的'));
  assert.equal(doc.words['構造'], undefined);
});

test('deleting a word drops its links', () => {
  const doc = emptyDoc();
  addWord(doc, '易しい', {});
  addWord(doc, '難しい', {});
  setLink(doc, '易しい', '難しい', 'antonym');
  deleteWord(doc, '難しい');
  assert.deepEqual(doc.links, []);
});

test('rescan fills in kanji and derivative links for imported words', () => {
  const doc = normalize({ words: { 対称: {}, 対称的: {} } });
  assert.deepEqual(rescanAll(doc), { kanjiCreated: 3, linksAdded: 1 });
  assert.deepEqual(rescanAll(doc), { kanjiCreated: 0, linksAdded: 0 }, 'a second rescan changes nothing');
});

test('the graph connects words to their kanji', () => {
  const doc = emptyDoc();
  addWord(doc, '構造', {});
  const graph = buildGraph(doc);
  assert.deepEqual(graph.parents.get(wordId('構造')), [kanjiId('構'), kanjiId('造')]);
  assert.deepEqual(graph.children.get(kanjiId('造')), [wordId('構造')]);
});
