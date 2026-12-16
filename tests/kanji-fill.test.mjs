// KANJIDIC2 readings for new kanji (site/js/core/kanji-fill.js): which kanji are filled,
// what the inspector still offers, loading the entries (fetch stubbed), and the watcher
// that fills kanji an edit added, as part of that edit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyDoc } from '../site/js/core/schema.js';
import { addKanji, addWord, missingKanji } from '../site/js/core/ops.js';
import {
  emptyKanji, fillReadings, missingReadings, loadReadings, fillEmptyKanji, newKanji, watchNewKanji,
} from '../site/js/core/kanji-fill.js';

const KANJIDIC = { 学: { o: ['ガク'], k: ['まな.ぶ'] }, 海: { o: ['カイ'], k: ['うみ'] }, 校: { o: ['コウ', 'キョウ'] } };
const infoOf = (ch) => KANJIDIC[ch] || null;

test('only kanji with no on and no kun are filled, with every reading, as copies', () => {
  const doc = emptyDoc();
  addKanji(doc, '学', { on: [], kun: [] });
  addKanji(doc, '海', { on: [], kun: ['うみ'] }); // has a reading: left as it is
  addKanji(doc, '校', { on: [], kun: [] });
  addKanji(doc, '無', { on: [], kun: [] }); // no entry: stays empty
  assert.deepEqual(emptyKanji(doc).sort(), ['学', '校', '無'].sort());
  assert.deepEqual(emptyKanji(doc, ['学', '海', '外']), ['学']);
  const filled = fillReadings(doc, Object.keys(doc.kanji), infoOf);
  assert.deepEqual(filled.sort(), ['学', '校'].sort());
  assert.deepEqual([doc.kanji['学'].on, doc.kanji['学'].kun], [['ガク'], ['まな.ぶ']]);
  assert.deepEqual([doc.kanji['校'].on, doc.kanji['校'].kun], [['コウ', 'キョウ'], []]);
  assert.deepEqual([doc.kanji['海'].on, doc.kanji['海'].kun], [[], ['うみ']]);
  assert.deepEqual(doc.kanji['無'].on, []);
  doc.kanji['学'].on.push('X');
  assert.deepEqual(KANJIDIC['学'].o, ['ガク']);
});

test('missingReadings leaves out readings the kanji has, in any kana and without dots', () => {
  const kanji = { on: ['がく'], kun: ['まなぶ'] };
  assert.deepEqual(missingReadings(kanji, { o: ['ガク', 'ガッ'], k: ['まな.ぶ', '-まなび'] }), { on: ['ガッ'], kun: ['-まなび'] });
  assert.deepEqual(missingReadings(kanji, null), { on: [], kun: [] });
  assert.deepEqual(missingReadings(undefined, { o: ['カイ'] }), { on: ['カイ'], kun: [] });
});

test('newKanji names the kanji a doc has that a set did not', () => {
  const doc = emptyDoc();
  addKanji(doc, '学', { on: [], kun: [] });
  addWord(doc, '学校', {});
  missingKanji(doc, '学校').forEach((ch) => addKanji(doc, ch));
  assert.deepEqual(newKanji(new Set(['学']), doc), ['校']);
});

// The kanji breakdown data, served by a stubbed fetch: radicals, parts and components
// (loadBasics needs all three) and the detail files (one per 256 code points).
function serve(files) {
  globalThis.fetch = async (url) => {
    const name = new URL(url).pathname.split('/').pop();
    const body = files[name];
    if (body === undefined) return { ok: false, status: 404, json: async () => null };
    return { ok: true, status: 200, json: async () => body };
  };
}
const detail = (ch) => (ch.codePointAt(0) >> 8).toString(16) + '.json';

test('loadReadings leaves out kanji it could not load (offline), and fillEmptyKanji then fills nothing', async () => {
  globalThis.fetch = async () => {
    throw new Error('offline');
  };
  assert.equal((await loadReadings(['学'])).size, 0);
  const doc = emptyDoc();
  addKanji(doc, '学', { on: [], kun: [] });
  assert.deepEqual(await fillEmptyKanji(doc), []);
  assert.deepEqual(doc.kanji['学'].on, []);
});

test('fillEmptyKanji fills a new map\'s empty kanji from the data', async () => {
  const files = { 'radicals.json': {}, 'parts.json': {}, 'components.json': {}, 'meta.json': {} };
  for (const [ch, e] of Object.entries(KANJIDIC)) files[detail(ch)] = { ...files[detail(ch)], [ch]: { r: 1, ...e } };
  serve(files);
  const doc = emptyDoc();
  addKanji(doc, '学', { on: [], kun: [] });
  addKanji(doc, '海', { on: ['カイ'], kun: [] });
  addKanji(doc, '無', { on: [], kun: [] });
  assert.deepEqual(await fillEmptyKanji(doc), ['学']);
  assert.deepEqual(doc.kanji['学'].kun, ['まな.ぶ']);
  assert.deepEqual(await fillEmptyKanji(emptyDoc()), []);
  const info = await loadReadings(['校', '無']);
  assert.deepEqual(info.get('校').o, ['コウ', 'キョウ']);
  assert.equal(info.get('無'), null);
});

// A store with just what the watcher uses: doc, currentMap, subscribe, edit, amend, undo
// steps counted.
function fakeStore(doc) {
  const subs = [];
  const store = {
    doc,
    currentMap: { id: 'm1' },
    steps: 0,
    subscribe: (fn) => subs.push(fn),
    emit: (reason) => subs.forEach((fn) => fn({ reason })),
    edit(fn, reason = 'edit') {
      store.steps++;
      fn(store.doc);
      store.emit(reason);
    },
    amend(fn, reason = 'edit') {
      fn(store.doc);
      store.emit(reason);
    },
  };
  return store;
}
const load = async (chars) => new Map(chars.map((ch) => [ch, infoOf(ch)]));

test('the watcher fills kanji an edit added, in the same undo step, and nothing else', async () => {
  const doc = emptyDoc();
  addKanji(doc, '海', { on: [], kun: [] }); // was there before: left for the clean-up
  const store = fakeStore(doc);
  const watch = watchNewKanji(store, load);
  store.edit((d) => {
    addWord(d, '学校', {});
    missingKanji(d, '学校').forEach((ch) => addKanji(d, ch));
  });
  await watch.settled();
  assert.equal(store.steps, 1);
  assert.deepEqual(doc.kanji['学'].on, ['ガク']);
  assert.deepEqual(doc.kanji['校'].on, ['コウ', 'キョウ']);
  assert.deepEqual(doc.kanji['海'].on, []);

  // A kanji added with readings keeps them; an undo or another map's change adds nothing.
  store.edit((d) => addKanji(d, '無', { on: ['ム'], kun: [] }));
  await watch.settled();
  assert.deepEqual(doc.kanji['無'].on, ['ム']);
  doc.kanji['外'] = { ...doc.kanji['無'], on: [], kun: [] };
  store.emit('undo');
  await watch.settled();
  assert.deepEqual(doc.kanji['外'].on, []);
});

test('the watcher skips kanji that are gone, typed into or on another map by the time the data comes', async () => {
  const doc = emptyDoc();
  const store = fakeStore(doc);
  let release;
  const slow = (chars) => new Promise((resolve) => (release = () => resolve(new Map(chars.map((ch) => [ch, infoOf(ch)])))));
  const watch = watchNewKanji(store, slow);
  store.edit((d) => {
    addKanji(d, '学', { on: [], kun: [] });
    addKanji(d, '海', { on: [], kun: [] });
  });
  delete doc.kanji['学']; // undone meanwhile
  doc.kanji['海'].kun = ['うみ']; // typed in meanwhile
  release();
  await watch.settled();
  assert.equal(doc.kanji['学'], undefined);
  assert.deepEqual([doc.kanji['海'].on, doc.kanji['海'].kun], [[], ['うみ']]);

  store.edit((d) => addKanji(d, '校', { on: [], kun: [] }));
  store.currentMap = { id: 'm2' };
  release();
  await watch.settled();
  assert.deepEqual(doc.kanji['校'].on, []);
});
