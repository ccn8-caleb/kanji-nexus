// More editing rules (site/js/core/ops.js): kanji edits, word updates, tags and link types.
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyDoc } from '../site/js/core/schema.js';
import {
  addKanji, updateKanji, renameKanji, deleteKanji, addWord, updateWord, toggleTag, setLink, removeLink, findLink, renameWord,
} from '../site/js/core/ops.js';

test('kanji can be added once, updated, renamed and deleted with their layout', () => {
  const doc = emptyDoc();
  assert.deepEqual(addKanji(doc, '学', { on: ['ガク'] }), { ok: true });
  assert.deepEqual(addKanji(doc, '学'), { ok: false, exists: true });
  assert.deepEqual(addKanji(doc, ''), { ok: false, exists: false });
  updateKanji(doc, '学', { notes: 'study' });
  updateKanji(doc, '無', { notes: 'ignored' });
  assert.equal(doc.kanji['学'].notes, 'study');
  assert.equal(doc.kanji['無'], undefined);
  doc.layout.kanji['学'] = [1, 2];
  addKanji(doc, '校');
  assert.equal(renameKanji(doc, '学', '校').ok, false);
  assert.equal(renameKanji(doc, '学', '學').ok, true);
  assert.deepEqual(doc.layout.kanji['學'], [1, 2]);
  assert.equal(doc.kanji['学'], undefined);
  deleteKanji(doc, '學');
  assert.equal(doc.kanji['學'], undefined);
  assert.equal(doc.layout.kanji['學'], undefined);
});

test('adding a word that exists is refused, and kanji creation can be turned off', () => {
  const doc = emptyDoc();
  addWord(doc, '学校', {}, { createKanji: false, linkDerivatives: false });
  assert.deepEqual(Object.keys(doc.kanji), []);
  assert.deepEqual(addWord(doc, '学校', {}), { ok: false, exists: true, createdKanji: [] });
  updateWord(doc, '学校', { reading: 'がっこう' });
  updateWord(doc, '無い', { reading: 'ない' });
  assert.equal(doc.words['学校'].reading, 'がっこう');
  assert.equal(doc.words['無い'], undefined);
});

test('tags toggle on and off', () => {
  const doc = emptyDoc();
  addWord(doc, '食べる', {});
  toggleTag(doc, '食べる', 'transitive');
  assert.deepEqual(doc.words['食べる'].tags, ['transitive']);
  toggleTag(doc, '食べる', 'transitive');
  assert.deepEqual(doc.words['食べる'].tags, []);
  toggleTag(doc, '無い', 'transitive'); // no word, no change
});

test('links take a known type, change type in place and can be removed', () => {
  const doc = emptyDoc();
  addWord(doc, '易しい', {});
  addWord(doc, '難しい', {});
  assert.equal(setLink(doc, '易しい', '易しい').ok, false);
  assert.equal(setLink(doc, '易しい', '無い').ok, false);
  setLink(doc, '難しい', '易しい', 'nonsense');
  assert.equal(findLink(doc, '易しい', '難しい')[2], 'related');
  setLink(doc, '易しい', '難しい', 'antonym');
  assert.equal(doc.links.length, 1);
  assert.equal(findLink(doc, '難しい', '易しい')[2], 'antonym');
  removeLink(doc, '難しい', '易しい');
  assert.deepEqual(doc.links, []);
});

test('renaming a word onto its link partner drops the self-link, and keeps its layout', () => {
  const doc = emptyDoc();
  addWord(doc, '構造', {});
  addWord(doc, '構造的', {});
  addWord(doc, '組織', {});
  setLink(doc, '構造', '組織', 'synonym');
  doc.layout.words['構造'] = [5, 6];
  assert.equal(renameWord(doc, '構造', '構成').ok, true);
  assert.deepEqual(doc.layout.words['構成'], [5, 6]);
  assert.ok(findLink(doc, '構成', '組織'));
  assert.equal(renameWord(doc, '構成', '構成').ok, false);
});
