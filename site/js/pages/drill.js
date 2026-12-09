// SRS Drill page: SM-2 flashcards over the kanji and words in the shared graph.
// Progress lives in its own storage key (core/srs.js); vocabulary is never modified here.
//
// A session is today's share of the deck (core/srs.js planToday): the reviews that are
// due, up to the daily review cap, then up to the day's new cards. Practice ahead drills
// the whole deck regardless. Each direction has its own schedule (srsKey).
//
// The session (queue, position, filters) is saved after every step, so leaving the
// page — "View in map", another tab, the app being closed — never loses it. It lasts
// until it is finished, restarted, or the filters or daily settings change.

import { icon } from '../c8/web-core/icons.js';
import { GRAMMAR_TAGS, LINK_TYPES, dictionaryLinks } from '../core/constants.js';
import { escapeHtml, isKanji, joinReadings } from '../c8/web-core/util.js';
import { loadSrs, saveSrs, resetSrs, onSrsChange, freshRecord, nextSm2, srsKey, isNew, planToday, loadDrillSettings, saveDrillSettings } from '../core/srs.js';
import { t, tr, onPrefsChange, applyStaticText } from '../c8/web-core/prefs.js';
import { isTyping, isCompact, onCompactChange } from '../c8/web-core/ui.js';
import { initPage, navigate, openInMap, DRILL_SESSION_KEY } from '../core/hub.js';
import { buildGraph } from '../core/graph.js';
import { examplesHtml } from '../core/examples.js';
import { openKanjiPopup, isKanjiPopupOpen } from '../core/kanji-popup.js';
import { loadBasics, loadDetail } from '../core/kanji-info.js';

const $ = (id) => document.getElementById(id);
const { store } = await initPage('drill');

const SCOPE_KEY = 'kanji_nexus_drill_scope';
const state = {
  srs: loadSrs(),
  settings: loadDrillSettings(), // new cards a day, review cap (this device)
  scope: localStorage.getItem(SCOPE_KEY) === 'all' ? 'all' : 'map', // this map | all maps
  graphs: null, // [graph] for the current scope, current map first
  deckType: 'all', // 'all' | 'word' | 'kanji'
  direction: 'kanji-to-reading', // | 'reading-to-kanji'
  tagFilter: 'all',
  practiceAll: false, // practice ahead: the whole deck, due or not, beyond today's limits
  queue: [],
  done: 0,
  reviewed: new Set(), // rated in this session (not re-added when the deck changes)
  flipped: false,
};

// A card's progress in the session's direction (each direction has its own schedule).
const keyOf = (card) => srsKey(card.id, state.direction);
const record = (card) => state.srs[keyOf(card)] || freshRecord();

// ---------------------------------------------------------------------------
// Deck
// ---------------------------------------------------------------------------
// Graphs in scope: the current map, or every map (current first so its context wins).
// Progress is keyed by node id ("w:構造"), so a word in several maps is one card.
async function loadGraphs() {
  if (state.scope === 'map') return [store.graph];
  const graphs = [store.graph];
  for (const m of store.maps) {
    if (m.id === store.currentMap?.id) continue;
    const d = await store.getMapDoc(m.id);
    if (d) graphs.push(buildGraph(d));
  }
  return graphs;
}

function allCards() {
  const seen = new Set();
  const cards = [];
  for (const g of state.graphs || [store.graph]) {
    for (const k of g.kanji.values()) {
      if (seen.has(k.id)) continue;
      seen.add(k.id);
      cards.push({ ...k, graph: g, reading: [joinReadings(k.on), joinReadings(k.kun)].filter(Boolean).join(' / '), tags: [] });
    }
    for (const w of g.words.values()) {
      if (seen.has(w.id)) continue;
      seen.add(w.id);
      cards.push({ ...w, graph: g });
    }
  }
  return cards;
}

// The deck: the cards the filters pick (kind, tag; Reading → Kanji needs a reading).
function inDeck(card) {
  if (state.deckType !== 'all' && card.kind !== state.deckType) return false;
  if (state.tagFilter !== 'all' && !card.tags.includes(state.tagFilter)) return false;
  if (state.direction === 'reading-to-kanji' && !card.reading) return false;
  return true;
}
const deckCards = () => allCards().filter(inDeck);

// Today's plan for the deck (see core/srs.js planToday). keep: card ids already in the
// session, taken first.
function plan(cards = deckCards(), keep = new Set()) {
  const byKey = new Map(cards.map((c) => [keyOf(c), c]));
  const p = planToday({ keys: [...byKey.keys()], records: state.srs, settings: state.settings, keep: new Set([...keep].map((id) => srsKey(id, state.direction))) });
  return { ...p, cards: [...p.reviews, ...p.fresh].map((k) => byKey.get(k)) };
}

// The session's cards: today's plan, or with Practice ahead the whole deck (due first,
// then the rest by when they're due, new cards shuffled at the end).
function sessionCards(keep = new Set()) {
  const cards = deckCards();
  if (!state.practiceAll) return plan(cards, keep).cards;
  const started = cards.filter((c) => !isNew(state.srs[keyOf(c)])).sort((a, b) => record(a).due - record(b).due);
  const fresh = cards.filter((c) => isNew(state.srs[keyOf(c)]));
  for (let i = fresh.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [fresh[i], fresh[j]] = [fresh[j], fresh[i]];
  }
  return [...started, ...fresh];
}

function rebuildQueue() {
  state.queue = sessionCards();
  state.done = 0;
  state.reviewed = new Set();
  state.flipped = false;
}

// ---------------------------------------------------------------------------
// Saved session
// ---------------------------------------------------------------------------
const FILTERS = ['scope', 'deckType', 'direction', 'tagFilter', 'practiceAll'];
// 2 (0.8.0): sessions are today's share of the deck. Older sessions (the whole deck at
// once) are dropped and a new one is planned.
const SESSION_VERSION = 2;

function saveSession() {
  try {
    if (!state.queue.length) return localStorage.removeItem(DRILL_SESSION_KEY); // finished
    const filters = Object.fromEntries(FILTERS.map((k) => [k, state[k]]));
    localStorage.setItem(
      DRILL_SESSION_KEY,
      JSON.stringify({ v: SESSION_VERSION, mapId: store.currentMap?.id, ...filters, queue: state.queue.map((c) => c.id), done: state.done, reviewed: [...state.reviewed], flipped: state.flipped })
    );
  } catch (_) {}
}

function loadSession() {
  try {
    const s = JSON.parse(localStorage.getItem(DRILL_SESSION_KEY) || 'null');
    if (s?.v !== SESSION_VERSION || !Array.isArray(s.queue)) return null;
    // "This map" sessions belong to the map they were started on.
    if (s.scope !== 'all' && s.mapId !== store.currentMap?.id) return null;
    return s;
  } catch (_) {
    return null;
  }
}

// Keep the session in step with the vocabulary and the day: cards whose word/kanji is
// gone drop out, card details are refreshed, and cards today's plan adds (newly due, or
// new cards after the limit was raised) join at the end.
function reconcile(ids, { flipped = state.flipped } = {}) {
  const byId = new Map(allCards().map((c) => [c.id, c]));
  const firstBefore = ids[0];
  state.queue = ids.map((id) => byId.get(id)).filter(Boolean);
  const queued = new Set(state.queue.map((c) => c.id));
  for (const c of sessionCards(queued)) if (!queued.has(c.id) && !state.reviewed.has(c.id)) state.queue.push(c);
  state.flipped = flipped && state.queue[0]?.id === firstBefore;
}

async function resume(saved) {
  for (const k of FILTERS) if (k in saved) state[k] = saved[k];
  state.graphs = await loadGraphs();
  state.done = saved.done || 0;
  state.reviewed = new Set(saved.reviewed || []);
  reconcile(saved.queue, { flipped: Boolean(saved.flipped) });
  saveSession();
  renderAll();
}

// Vocabulary changed (an edit, an import, a sync): update the session, don't restart it.
async function refreshDeck() {
  state.graphs = await loadGraphs();
  reconcile(state.queue.map((c) => c.id));
  saveSession();
  renderAll();
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
// Today's numbers for the deck in this direction: reviews and new cards still to do
// today (within the daily settings), and how many cards are learning or mastered.
function renderStatus() {
  const cards = deckCards();
  const today = plan(cards);
  let learning = 0;
  let mastered = 0;
  for (const c of cards) {
    const rec = state.srs[keyOf(c)];
    if (isNew(rec)) continue;
    rec.interval >= 7 ? mastered++ : learning++;
  }
  const n = state.settings.newPerDay;
  const box = (label, value, color) => `<div class="stat-box"><span class="stat-label">${label}</span><span class="stat-num" style="color: var(${color});">${value}</span></div>`;
  $('srs-status-grid').innerHTML =
    box(t('本日の復習', 'Reviews Today'), today.reviews.length, '--accent-primary') +
    box(t(`本日の新規（1日${n}枚）`, `New Today (${n} a day)`), today.fresh.length, '--accent-purple') +
    box(t('学習中', 'Learning'), learning, '--accent-amber') +
    box(t('定着済 (7日以上)', 'Mastered (7d+)'), mastered, '--accent-secondary');
}

function renderControls() {
  document.querySelectorAll('[data-deck-type]').forEach((b) => b.classList.toggle('active', b.dataset.deckType === state.deckType));
  document.querySelectorAll('[data-dir]').forEach((b) => b.classList.toggle('active', b.dataset.dir === state.direction));
  document.querySelectorAll('[data-scope]').forEach((b) => b.classList.toggle('active', b.dataset.scope === state.scope));
  const cram = $('btn-toggle-cram');
  cram.classList.toggle('active', state.practiceAll);
  cram.textContent = state.practiceAll ? t('先取り練習中', 'Practice Ahead: ON') : t('先取り練習', 'Practice Ahead');
  const newInput = $('set-new-per-day');
  const capInput = $('set-review-cap');
  if (document.activeElement !== newInput) newInput.value = state.settings.newPerDay;
  if (document.activeElement !== capInput) capInput.value = state.settings.reviewCap ?? '';
  capInput.placeholder = t('なし', 'None');

  const pills = [{ id: 'all', ja: '全品詞', en: 'All Tags' }, ...GRAMMAR_TAGS];
  $('drill-tag-pills').innerHTML = pills
    .map((p) => `<button type="button" class="tag-pill${state.tagFilter === p.id ? ' active' : ''}" data-dtag="${p.id}">${tr(p)}</button>`)
    .join('');

  // One-line summary shown on phones while the filters are folded away.
  const deck = { all: t('すべて', 'All'), word: t('熟語', 'Words'), kanji: t('漢字', 'Kanji') }[state.deckType];
  const dir = state.direction === 'kanji-to-reading' ? t('漢字→読み', 'Kanji→Reading') : t('読み→漢字', 'Reading→Kanji');
  const tag = state.tagFilter === 'all' ? '' : ` · ${tr(GRAMMAR_TAGS.find((g) => g.id === state.tagFilter))}`;
  const scopeLabel = state.scope === 'all' ? t('全マップ', 'All maps') : store.currentMap?.name || '';
  $('controls-summary-text').textContent = `${scopeLabel} · ${deck} · ${dir}${tag}${state.practiceAll ? ` · ${t('先取り', 'Ahead')}` : ` · ${t(`新規${state.settings.newPerDay}/日`, `${state.settings.newPerDay} new/day`)}`}`;

  const total = state.done + state.queue.length;
  $('session-progress-fill').style.width = `${total ? Math.round((state.done / total) * 100) : 100}%`;
  $('session-progress-text').textContent = t(`${state.done} / ${total} 完了`, `${state.done} / ${total} done`);
  $('btn-restart-session').hidden = !state.done;
}

const intervalLabel = (days) => (days <= 0 ? t('すぐ再出題', '< 1 min') : days === 1 ? t('1日後', '1 day') : t(`${days}日後`, `${days} days`));

function renderEmpty(stage) {
  const empty = allCards().length === 0;
  const today = state.practiceAll || empty ? null : plan();
  // Today's share is done but the deck has more: new cards (tomorrow's), or reviews past the cap.
  const more = today && (today.unseen > 0 || today.moreDue > 0);
  const sub = empty
    ? t('先に「マップ」で漢字や熟語を追加すると、自動的にここに表示されます。', 'Add kanji or compounds in the Map view first, and they will appear here automatically.')
    : more
      ? [
          today.unseen ? t(`明日は新しいカードが${Math.min(today.unseen, state.settings.newPerDay)}枚あります（未学習 ${today.unseen}枚）。`, `Tomorrow brings ${Math.min(today.unseen, state.settings.newPerDay)} new cards (${today.unseen} not started yet).`) : '',
          today.moreDue ? t(`復習の上限に達したため、${today.moreDue}枚は明日以降に回ります。`, `${today.moreDue} reviews wait for tomorrow: today's review cap is reached.`) : '',
          t('もっと進めたい場合は先取り練習ができます。', 'To keep going, you can practice ahead.'),
        ].filter(Boolean).join(' ')
      : t('この条件の復習予定カードはすべて完了しました。先取り練習で追加練習するか、マップでネットワークを確認できます。', 'All scheduled cards in this filter are up to date. You can practice ahead or inspect your network in the Map.');
  stage.innerHTML = `
    <div class="flashcard">
      <div class="done-state">
        <div class="done-icon">${icon('check')}</div>
        <div class="done-title">${empty ? t('カードデータがありません', 'No Kanji or Vocabulary Found') : t('本日の分が完了しました！', "Today's cards are done!")}</div>
        <div class="done-sub">${sub}</div>
        <div class="done-actions">
          ${!empty && !state.practiceAll ? `<button type="button" data-action="cram-now" class="primary-pill-btn">${t('先取り練習を始める', 'Practice Ahead')}</button>` : ''}
          <button type="button" data-action="open-map" class="tb-btn">${icon('map')}${t('マップを開く', 'Open Map')}</button>
        </div>
      </div>
    </div>`;
}

// After the reveal, each kanji of the card's word can be tapped for its details (the
// kanji pop-up). Before it, the word is plain text: a tap there flips the card.
function tappableKanji(label) {
  return [...label]
    .map((ch) => (isKanji(ch) ? `<button type="button" class="kanji-tap" data-kanji-pop="${escapeHtml(ch)}">${escapeHtml(ch)}</button>` : escapeHtml(ch)))
    .join('');
}

function kanjiChip(k) {
  const sub = k.on[0] || k.kun[0];
  return `<button type="button" class="ctx-chip" data-kanji-pop="${escapeHtml(k.label)}">${escapeHtml(k.label)}${sub ? ` <span class="ctx-sub">${escapeHtml(sub)}</span>` : ''}</button>`;
}

function contextChip(node, sub, color) {
  return `<button type="button" class="ctx-chip" data-jump-id="${escapeHtml(node.id)}" ${color ? `style="border-color:${color};"` : ''}>${escapeHtml(node.label)}${
    sub ? ` <span class="ctx-sub">${escapeHtml(sub)}</span>` : ''
  }</button>`;
}

function renderBack(card) {
  const g = card.graph || store.graph; // context from the map the card came from
  const boxes = [];
  const box = (title, chips) => `<div class="context-box"><div class="context-title">${title}</div><div class="chip-list">${chips}</div></div>`;

  if (card.kind === 'word') {
    const parents = g.parents.get(card.id).map((pid) => g.kanji.get(pid));
    if (parents.length) {
      boxes.push(box(t('構成親漢字 (クリックで詳細)', 'Constituent Kanji (Click for details)'), parents.map(kanjiChip).join('')));
    }
    const links = g.linksOf.get(card.id);
    if (links.length) {
      boxes.push(
        box(
          t('関連語リンク', 'Related Compounds'),
          links.map(({ id, type }) => {
            const m = LINK_TYPES[type];
            return contextChip({ id, label: `${m.short}·${g.words.get(id).label}` }, '', m.color);
          }).join('')
        )
      );
    }
  } else {
    const kids = g.children.get(card.id).map((wid) => g.words.get(wid));
    if (kids.length) {
      boxes.push(box(t(`関連する熟語 (${kids.length})`, `Connected Compounds (${kids.length})`), kids.slice(0, 8).map((w) => contextChip(w, w.reading)).join('')));
    }
  }
  boxes.push(
    box(
      t('外部辞書', 'Dictionary Lookup'),
      dictionaryLinks(card.label, card.kind)
        .map((d) => `<a class="ctx-chip" href="${d.url}" target="_blank" rel="noopener noreferrer">${escapeHtml(d.name)}${icon('external')}</a>`)
        .join('')
    )
  );

  const reveal =
    state.direction === 'kanji-to-reading'
      ? `<div class="answer-reading">${escapeHtml(card.reading || t('読み未登録', 'No reading saved'))}</div>`
      : `<div class="answer-kanji-reveal">${tappableKanji(card.label)}</div>`;
  return `
    <div class="answer-divider"></div>
    <div class="answer-panel">
      <div class="answer-main-row">
        ${reveal}
        ${card.meaning && state.direction === 'kanji-to-reading' ? `<div class="answer-meaning">${escapeHtml(card.meaning)}</div>` : ''}
        ${card.notes && state.direction === 'kanji-to-reading' ? `<div class="answer-note">${escapeHtml(card.notes)}</div>` : ''}
      </div>
      ${card.examples?.length ? `<div class="answer-examples">${examplesHtml(card.examples, card.label, { limit: 2 })}</div>` : ''}
      <div class="context-grid">${boxes.join('')}</div>
    </div>`;
}

// The kanji pop-up's breakdown needs a small data file per block of kanji, which the
// service worker keeps once loaded. Loading those of the next cards' kanji ahead lets a
// session that goes offline (a phone on a train) still show them. Nothing is loaded
// when the data isn't installed; failures are left to the pop-up, which says so.
const PRELOAD_CARDS = 20;
function preloadDetails() {
  const chars = new Set();
  for (const card of state.queue.slice(0, PRELOAD_CARDS)) for (const ch of card.label) if (isKanji(ch)) chars.add(ch);
  if (!chars.size) return;
  loadBasics()
    .then((basics) => basics && Promise.all([...chars].map(loadDetail)))
    .catch(() => {});
}

function renderCard() {
  const stage = $('card-stage');
  preloadDetails();
  if (!state.queue.length) return renderEmpty(stage);

  const card = state.queue[0];
  const rec = record(card);
  const status =
    rec.reps === 0 ? t('未学習', 'New') : rec.interval >= 7 ? t(`定着 (${rec.interval}日)`, `Mastered (${rec.interval}d)`) : t(`学習中 (${rec.interval}日)`, `Learning (${rec.interval}d)`);
  const tagChips = card.tags
    .map((id) => `<span class="srs-state-badge tag">${tr(GRAMMAR_TAGS.find((tg) => tg.id === id))}</span>`)
    .join('');
  const tags = tagChips ? `<div class="chip-list centered">${tagChips}</div>` : '';
  const hint = state.flipped
    ? ''
    : `<div class="flip-hint">${
        state.direction === 'kanji-to-reading'
          ? t('カードをタップ または Spaceキーで答えを表示', 'Tap card or press Space to reveal answer')
          : t('カードをタップ または Spaceキーで漢字を表示', 'Tap card or press Space to reveal kanji')
      }</div>`;

  const front =
    state.direction === 'kanji-to-reading'
      ? `<div class="prompt-hero">${state.flipped ? tappableKanji(card.label) : escapeHtml(card.label)}</div>${tags}${hint}`
      : `<div class="prompt-reading-hero">${escapeHtml(card.reading || '—')}</div>
         <div class="prompt-mask">${escapeHtml([...card.label].map((ch) => (isKanji(ch) ? '〇' : ch)).join(''))}</div>
         ${tags}
         ${card.meaning ? `<div class="prompt-sub">${escapeHtml(card.meaning)}</div>` : ''}
         ${card.notes ? `<div class="prompt-sub">${escapeHtml(card.notes)}</div>` : ''}
         ${hint}`;

  const ratings = [
    [1, t('もう一度', 'Again'), 'rate-again'],
    [2, t('難しい', 'Hard'), 'rate-hard'],
    [3, t('正解', 'Good'), 'rate-good'],
    [4, t('簡単', 'Easy'), 'rate-easy'],
  ];
  const footer = state.flipped
    ? `<div class="rating-grid">${ratings
        .map(([q, label, cls]) => `<button type="button" class="rate-btn ${cls}" data-rate="${q}"><span class="rate-title"><span class="rate-key">${q} · </span>${label}</span><span class="rate-int">${intervalLabel(nextSm2(rec, q).interval)}</span></button>`)
        .join('')}</div>`
    : `<button type="button" data-action="flip" class="reveal-btn-full">${t('答えを表示する (Space)', 'Show Answer (Space)')}</button>`;

  stage.innerHTML = `
    <div class="flashcard">
      <div class="card-top-meta">
        <div class="card-badges">
          <span class="type-badge ${card.kind === 'kanji' ? 'primary' : 'secondary'}">${card.kind === 'kanji' ? t('親漢字', 'Primary Kanji') : t('熟語・語彙', 'Compound / Vocab')}</span>
          <span class="srs-state-badge">${status}</span>
        </div>
        <button type="button" class="jump-map-btn" data-jump-id="${escapeHtml(card.id)}">${icon('map')}${t('マップで確認', 'View in Map')}</button>
      </div>
      <div class="card-center" data-action="flip">${front}</div>
      ${state.flipped ? renderBack(card) : ''}
      ${footer}
    </div>`;
}

function renderAll() {
  renderStatus();
  renderControls();
  renderCard();
  applyStaticText(document.querySelector('main'));
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------
function flip() {
  if (state.flipped || !state.queue.length) return;
  state.flipped = true;
  saveSession();
  renderCard();
}

function rate(quality) {
  const card = state.queue.shift();
  if (!card) return;
  state.srs[keyOf(card)] = nextSm2(record(card), quality);
  saveSrs(state.srs, { source: 'drill' });
  state.reviewed.add(card.id);
  // "Again" comes back two cards later in this session.
  if (quality === 1) state.queue.splice(Math.min(2, state.queue.length), 0, card);
  else state.done++;
  state.flipped = false;
  saveSession();
  renderAll();
}

async function refilter(patch) {
  Object.assign(state, patch);
  state.graphs = await loadGraphs();
  rebuildQueue();
  saveSession();
  renderAll();
}

document.querySelector('main').addEventListener('click', (e) => {
  // A kanji (only there after the reveal) opens its details and does nothing else: the
  // card neither flips nor advances; only a rating moves the drill on.
  const pop = e.target.closest('[data-kanji-pop]');
  if (pop) {
    const card = state.queue[0];
    return openKanjiPopup(pop.dataset.kanjiPop, { graph: card?.graph || store.graph, openInMap: (id) => openInMap(id, { from: 'drill' }) });
  }
  const jump = e.target.closest('[data-jump-id]');
  if (jump) return openInMap(jump.dataset.jumpId, { from: 'drill' });
  const r = e.target.closest('[data-rate]');
  if (r) return rate(Number(r.dataset.rate));

  const action = e.target.closest('[data-action]')?.dataset.action;
  if (action === 'flip') return flip();
  if (action === 'cram-now') return refilter({ practiceAll: true });
  if (action === 'open-map') return navigate('map');

  const deck = e.target.closest('[data-deck-type]')?.dataset.deckType;
  if (deck) return refilter({ deckType: deck });
  const dir = e.target.closest('[data-dir]')?.dataset.dir;
  if (dir) return refilter({ direction: dir });
  const tag = e.target.closest('[data-dtag]')?.dataset.dtag;
  if (tag) return refilter({ tagFilter: tag, deckType: tag !== 'all' && state.deckType === 'kanji' ? 'word' : state.deckType });
  const scope = e.target.closest('[data-scope]')?.dataset.scope;
  if (scope) {
    localStorage.setItem(SCOPE_KEY, scope);
    return refilter({ scope });
  }
  if (e.target.closest('#btn-toggle-cram')) return refilter({ practiceAll: !state.practiceAll });
  if (e.target.closest('#btn-restart-session')) return refilter({});
});

// Daily settings: the session keeps its cards and takes on the new limits (more new
// cards join when the limit goes up; unrated ones beyond it leave when it goes down).
function applySettings(patch) {
  state.settings = saveDrillSettings(patch);
  const keep = new Set(state.queue.map((c) => c.id));
  const today = sessionCards(keep);
  const inToday = new Set(today.map((c) => c.id));
  const first = state.queue[0]?.id;
  state.queue = [...state.queue.filter((c) => inToday.has(c.id)), ...today.filter((c) => !keep.has(c.id) && !state.reviewed.has(c.id))];
  state.flipped = state.flipped && state.queue[0]?.id === first;
  saveSession();
  renderAll();
}
$('set-new-per-day').addEventListener('change', (e) => applySettings({ newPerDay: e.target.value }));
$('set-review-cap').addEventListener('change', (e) => applySettings({ reviewCap: e.target.value === '' ? null : e.target.value }));

$('btn-reset-srs').addEventListener('click', () => {
  if (!confirm(t('復習ドリルの学習履歴をすべてリセットしますか？', 'Reset all spaced-repetition review progress?'))) return;
  resetSrs();
  state.srs = {};
  refilter({});
});

document.addEventListener('keydown', (e) => {
  // With a kanji's details open, keys belong to it: no flipping or rating behind it.
  if (isTyping() || !state.queue.length || isKanjiPopupOpen()) return;
  if (e.code === 'Space' || e.key === 'Enter') {
    if (!state.flipped) {
      e.preventDefault();
      flip();
    }
  } else if (state.flipped && ['1', '2', '3', '4'].includes(e.key)) {
    e.preventDefault();
    rate(Number(e.key));
  }
});

// New or edited vocabulary (this tab via import, or another tab) re-syncs the deck.
// Filters are always open on desktop and folded behind the summary on phones.
const controls = $('drill-controls');
const syncControls = () => (controls.open = !isCompact());
onCompactChange(syncControls);
syncControls();
// Picking a filter on a phone folds the panel again so the card is back in view.
controls.addEventListener('click', (e) => {
  if (isCompact() && e.target.closest('[data-deck-type], [data-dir]')) controls.open = false;
});

store.subscribe(({ reason }) => {
  // Another map opened (switcher, another tab): a "this map" session belongs to the old one.
  if (reason === 'switch' && state.scope !== 'all') return refilter({});
  refreshDeck();
});
// Progress changed elsewhere (sync, another tab, an import): new numbers, same session.
onSrsChange(({ source }) => {
  if (source === 'drill') return;
  state.srs = loadSrs();
  renderStatus();
  if (!state.flipped) renderCard();
});
onPrefsChange(renderAll);
const saved = loadSession();
if (saved) await resume(saved);
else await refilter({});
