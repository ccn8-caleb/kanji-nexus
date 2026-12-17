// SRS Drill page: SM-2 flashcards over the kanji and words in the shared graph.
// Progress lives in its own storage key (core/srs.js); vocabulary is never modified here.
//
// Two views: the home page, where the page opens, and the session (one card at a time).
// The home page leads with today's goal and Start/Resume, then today's numbers in one
// line, the deck in one line (Change opens every filter and Practice ahead, a bottom
// sheet on phones), and What's ahead and the settings, folded. A revealed card shows the
// answer and the ratings; the rest (部首, compounds, kanji, examples, dictionaries, View
// in map) is under Details (D), a pop-up or a bottom sheet. Returning from "View in map"
// goes straight back to the session.
//
// A session is today's share of the deck (core/srs.js planToday): the reviews that are
// due, up to the daily review cap, then up to the day's new cards. Practice ahead drills
// the whole deck regardless. Each direction has its own schedule (srsKey).
//
// Cards: the kanji and words of the maps in scope, and a component card (c:氵) for each
// component two or more of those kanji share (front the shape, back its name and the
// kanji containing it; Kanji → Reading only). Component cards need the kanji breakdown
// data, which is loaded before a session is planned or resumed.
//
// Feedback is about today (core/progress.js): "8 / 22 today" in the session, a summary
// when it's done, milestones as they're passed, a day streak (unless turned off in the
// settings), and a backlog after a break spread over days at the review cap.
//
// The session (queue, position, filters) is saved after every step, so leaving the
// page — "View in map", another tab, the app being closed — never loses it. It lasts
// until it is finished, restarted, or the filters or daily settings change.

import { icon } from '../c8/web-core/icons.js';
import { GRAMMAR_TAGS, LINK_TYPES, dictionaryLinks } from '../core/constants.js';
import { escapeHtml, isKanji, joinReadings } from '../c8/web-core/util.js';
import { loadSrs, saveSrs, resetSrs, onSrsChange, onDrillDataChange, freshRecord, nextSm2, srsKey, isNew, planToday, loadDrillSettings, saveDrillSettings, todayProgress, forecast, forecastSummary, dayOf, dayStart } from '../core/srs.js';
import { t, tr, onPrefsChange, applyStaticText, getLang } from '../c8/web-core/prefs.js';
import { isTyping, toast, openModal, closeModal, anyModalOpen } from '../c8/web-core/ui.js';
import { initPage, navigate, openInMap, DRILL_SESSION_KEY } from '../core/hub.js';
import { buildGraph } from '../core/graph.js';
import { examplesHtml } from '../core/examples.js';
import { openKanjiPopup } from '../core/kanji-popup.js';
import { loadBasics, loadDetail, cachedBasics, cachedDetail, componentInfo, glyph, sharedComponents, componentCard, radicalLine, lookupTarget } from '../core/kanji-info.js';
import { activityDays, streak, loadDays, logDay, milestoneCounts, milestonesCrossed, emptyStats, cleanStats, addRating, accuracy, backlog } from '../core/progress.js';
import { cleanFilters, sameFilters, deckContext, inDeck as matchesDeck, loadDecks, saveDecks, addDeck, removeDeck, STATUSES, MASTERED_DAYS } from '../core/decks.js';

const $ = (id) => document.getElementById(id);
const { store } = await initPage('drill');

const SCOPE_KEY = 'kanji_nexus_drill_scope';
// sessionStorage (this tab): the session was left for the map with "View in map", so the
// page reopens on the session rather than the home page.
const VIEW_KEY = 'kanji_nexus_drill_view';
const state = {
  view: 'home', // 'home' | 'session'
  srs: loadSrs(),
  settings: loadDrillSettings(), // new cards a day, review cap (this device)
  // The deck: the current filters (core/decks.js), and the saved decks to pick from.
  scope: localStorage.getItem(SCOPE_KEY) === 'all' ? 'all' : 'map', // this map | all maps | a map id
  graphs: null, // [graph] for the current scope, current map first
  deckType: 'all', // 'all' | 'word' | 'kanji' | 'component'
  direction: 'kanji-to-reading', // | 'reading-to-kanji'
  tags: [], // grammar tags (any of them)
  cluster: null, // kanji id whose cluster the deck is
  component: null, // component whose family the deck is
  status: 'all', // 'all' | 'new' | 'due' | 'learning' | 'mastered'
  decks: loadDecks(),
  practiceAll: false, // practice ahead: the whole deck, due or not, beyond today's limits
  queue: [],
  done: 0,
  reviewed: new Set(), // rated in this session (not re-added when the deck changes)
  stats: emptyStats(), // this session's numbers, for its summary (core/progress.js)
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
// A deck saved on another map keeps that map (scope = its id); if it was deleted, the
// open map stands in.
async function loadGraphs() {
  if (state.scope === 'map' || state.scope === store.currentMap?.id) return [store.graph];
  if (state.scope !== 'all') {
    const d = store.maps.some((m) => m.id === state.scope) ? await store.getMapDoc(state.scope) : null;
    return [d ? buildGraph(d) : store.graph];
  }
  const graphs = [store.graph];
  for (const m of store.maps) {
    if (m.id === store.currentMap?.id) continue;
    const d = await store.getMapDoc(m.id);
    if (d) graphs.push(buildGraph(d));
  }
  return graphs;
}

// A kanji in several maps is one card, from the first map that has readings for it (an
// empty copy in the open map doesn't hide the readings another map has).
function allCards() {
  const seen = new Set();
  const cards = [];
  const kanjiAt = new Map(); // kanji id → its index in cards
  for (const g of state.graphs || [store.graph]) {
    for (const k of g.kanji.values()) {
      const card = { ...k, graph: g, reading: [joinReadings(k.on), joinReadings(k.kun)].filter(Boolean).join(' / '), tags: [] };
      if (kanjiAt.has(k.id)) {
        const i = kanjiAt.get(k.id);
        if (!cards[i].reading && card.reading) cards[i] = card;
        continue;
      }
      seen.add(k.id);
      kanjiAt.set(k.id, cards.length);
      cards.push(card);
    }
    for (const w of g.words.values()) {
      if (seen.has(w.id)) continue;
      seen.add(w.id);
      cards.push({ ...w, graph: g });
    }
  }
  const graph = (state.graphs || [store.graph])[0];
  for (const c of sharedInScope()) cards.push({ ...componentCard(cachedBasics().table, cachedBasics().components, c), graph, tags: [] });
  return cards;
}

// Components two or more kanji in scope share (core/kanji-info.js sharedComponents):
// the component cards, and the component filter's choices. None until the breakdown
// data has loaded, or without it.
function sharedInScope() {
  const basics = cachedBasics();
  if (!basics) return [];
  const labels = [];
  for (const g of state.graphs || [store.graph]) for (const k of g.kanji.values()) labels.push(k.label);
  return sharedComponents(basics.parts, basics.components, labels);
}

// The deck: the cards the filters pick (core/decks.js inDeck; Reading → Kanji needs a
// reading). The component filter needs the kanji breakdown data (loaded at start).
const filters = () => cleanFilters(Object.fromEntries(FILTER_KEYS.map((k) => [k, state[k]])));
function deckCards() {
  const f = filters();
  const ctx = { ...deckContext(f, state.graphs || [store.graph], cachedBasics()?.parts), records: state.srs, now: Date.now() };
  return allCards().filter((c) => matchesDeck(c, f, ctx));
}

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
  state.stats = emptyStats();
  state.flipped = false;
}

// ---------------------------------------------------------------------------
// Saved session
// ---------------------------------------------------------------------------
const FILTER_KEYS = ['scope', 'deckType', 'direction', 'tags', 'cluster', 'component', 'status'];
const FILTERS = [...FILTER_KEYS, 'practiceAll'];
// 2 (0.8.0): sessions are today's share of the deck. Older sessions (the whole deck at
// once) are dropped and a new one is planned.
const SESSION_VERSION = 2;

function saveSession() {
  try {
    if (!state.queue.length) return localStorage.removeItem(DRILL_SESSION_KEY); // finished
    const saved = Object.fromEntries(FILTERS.map((k) => [k, state[k]]));
    localStorage.setItem(
      DRILL_SESSION_KEY,
      JSON.stringify({ v: SESSION_VERSION, mapId: store.currentMap?.id, ...saved, queue: state.queue.map((c) => c.id), done: state.done, reviewed: [...state.reviewed], stats: state.stats, flipped: state.flipped })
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
  Object.assign(state, cleanFilters(saved), { practiceAll: Boolean(saved.practiceAll) });
  state.graphs = await loadGraphs();
  await loadBasics().catch(() => {}); // component cards (and a component filter) need it
  state.done = saved.done || 0;
  state.reviewed = new Set(saved.reviewed || []);
  state.stats = cleanStats(saved.stats);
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
    rec.interval >= MASTERED_DAYS ? mastered++ : learning++;
  }
  const n = state.settings.newPerDay;
  const en = getLang() === 'en';
  const item = (value, ja, label, color) => {
    const num = `<span class="stat-num" style="color: var(${color});">${value}</span>`;
    return `<span class="stat-item stat-box">${en ? `${num}${label}` : `${ja} ${num}`}</span>`;
  };
  $('srs-status-grid').innerHTML =
    item(today.reviews.length, '本日の復習', 'reviews today', '--accent-primary') +
    item(today.fresh.length, `本日の新規（1日${n}枚）`, `new today (${n} a day)`, '--accent-purple') +
    item(learning, '学習中', 'learning', '--accent-amber') +
    item(mastered, '定着（7日以上）', 'mastered (7d+)', '--accent-secondary');
}

// The home page: today's goal and the button that starts or resumes the session.
function renderHome() {
  const today = plan();
  const progress = todayProgress(today);
  const left = state.queue.length;
  const started = state.done > 0 || state.reviewed.size > 0;
  $('goal-line').textContent = state.practiceAll
    ? t(`先取り練習: このデッキの${left}枚`, `Practice ahead: ${left} cards in this deck`)
    : progress.left
      ? t(`残り: 復習 ${today.reviews.length}枚・新規 ${today.fresh.length}枚`, `Still to do: ${today.reviews.length} reviews and ${today.fresh.length} new cards`)
      : t('今日の分はすべて完了しました。', "Today's cards are all done.");
  const btn = $('btn-start-session');
  btn.dataset.action = left ? 'start' : 'cram-now';
  btn.textContent = !left
    ? t('先取り練習', 'Practice ahead')
    : started
      ? t(`続ける · ${state.done} / ${state.done + left}`, `Resume · ${state.done} / ${state.done + left}`)
      : t(`始める · ${left}枚`, `Start · ${left} cards`);
  $('today-progress-fill').style.width = `${progress.total ? Math.round((progress.done / progress.total) * 100) : 100}%`;
  $('today-progress-text').textContent = todayText(progress);
  renderStreak($('streak-line'));
  renderBacklog(today);
  renderForecast();
}

const todayText = (p) => t(`今日 ${p.done} / ${p.total}`, `${p.done} / ${p.total} today`);

// The day streak (core/progress.js), from this device's log and the progress records.
const streakNow = () => streak(activityDays(state.srs, loadDays()), dayOf(Date.now()));

// The streak line, unless the setting hides it or there's no streak yet. While today's
// cards aren't done, it says they keep the streak going.
function streakText() {
  const s = streakNow();
  if (!state.settings.showStreak || !s.current) return '';
  return s.doneToday ? t(`連続 ${s.current}日`, `${s.current}-day streak`) : t(`連続 ${s.current}日。今日の分で続きます`, `${s.current}-day streak: today's cards keep it going`);
}
function renderStreak(el) {
  el.textContent = streakText();
  el.hidden = !el.textContent;
}

// Reviews piled up (core/progress.js backlog): beyond the review cap, how long it takes
// at the cap; after a break with no cap, a cap that spreads them over a few days.
function renderBacklog(today) {
  const el = $('backlog-note');
  const b = state.practiceAll ? null : backlog({ reviews: today.reviews.length, moreDue: today.moreDue, cap: state.settings.reviewCap, away: streakNow().away });
  el.hidden = !b;
  if (!b) return;
  el.innerHTML = b.cap
    ? escapeHtml(
        t(`上限を超えた復習が${b.waiting}枚あります。1日${b.cap}枚なら、あと約${b.days}日で追いつきます。`, `${b.waiting} reviews wait beyond today's cap. At ${b.cap} a day, you'll catch up in about ${b.days} more days.`)
      )
    : `${escapeHtml(t(`お休みの間に復習が${b.waiting}枚たまりました。1日${b.suggested}枚に分けると、約${b.days}日で追いつきます。`, `${b.waiting} reviews piled up while you were away. At ${b.suggested} a day, you'll catch up in about ${b.days} days.`))}
       <button type="button" class="tb-btn" data-action="spread" data-cap="${b.suggested}">${escapeHtml(t(`1日${b.suggested}枚にする`, `Spread over ${b.days} days`))}</button>`;
}

const milestoneText = ({ kind, value }) =>
  ({ started: t(`${value}枚のカードを始めました`, `${value} cards started`), mastered: t(`${value}枚が定着しました`, `${value} cards mastered`), streak: t(`${value}日連続`, `${value} days in a row`) })[kind];

// What's ahead for this deck at the current New / day, if reviews go well (core/srs.js
// forecast): the day every card has been started, and reviews a day for 30 days.
function renderForecast() {
  const cards = deckCards();
  const n = state.settings.newPerDay;
  const f = forecast({ keys: cards.map(keyOf), records: state.srs, newPerDay: n });
  const today = dayOf(Date.now());
  const locale = getLang() === 'en' ? 'en' : 'ja';
  const date = (d) => new Date(dayStart(today + d)).toLocaleDateString(locale, { month: 'short', day: 'numeric' });
  $('forecast-started').textContent = !cards.length
    ? t('このデッキにはまだカードがありません。', 'This deck has no cards yet.')
    : !f.unseen
      ? t('このデッキのカードはすべて学習を始めています。', 'Every card in this deck has been started.')
      : f.allStartedIn === null
        ? t(`未学習 ${f.unseen}枚: 「新規 / 日」を1以上にすると始まります。`, `${f.unseen} cards not started: set New / day above 0 to start them.`)
        : f.allStartedIn === 0
          ? t(`残りの新規${f.unseen}枚は今日で始まります。`, `The last ${f.unseen} new cards start today.`)
          : t(`${date(f.allStartedIn)}にすべてのカードが始まります（新規${f.unseen}枚、1日${n}枚、あと${f.allStartedIn}日）。`, `Every card started by ${date(f.allStartedIn)}: ${f.unseen} new cards at ${n} a day, ${f.allStartedIn} more days.`);
  const { peak, peakDay, average } = forecastSummary(f);
  const label = (d, i) => t(`${date(i)}: 復習 ${d.reviews}枚・新規 ${d.fresh}枚`, `${date(i)}: ${d.reviews} reviews, ${d.fresh} new`);
  const ticks = [0, 7, 14, 21, 29].filter((i) => i < f.perDay.length);
  $('forecast-chart').innerHTML = cards.length
    ? `<div class="fc-plot">
        <span class="fc-max">${peak}</span>
        <div class="fc-bars" id="forecast-bars" role="img" aria-label="${escapeHtml(t(`今後${f.perDay.length}日の1日あたりの復習数。最多 ${peak}枚、平均 ${average}枚`, `Reviews a day for the next ${f.perDay.length} days: at most ${peak}, about ${average} on average`))}">${f.perDay
          .map((d, i) => `<span class="fc-bar${i === 0 ? ' today' : ''}" style="--h:${peak ? Math.round((d.reviews / peak) * 100) : 0}%" title="${escapeHtml(label(d, i))}"></span>`)
          .join('')}</div>
      </div>
      <div class="fc-axis">${ticks.map((i) => `<span style="--at:${(i / Math.max(1, f.perDay.length - 1)) * 100}%">${i === 0 ? t('今日', 'Today') : date(i)}</span>`).join('')}</div>
      <details class="fc-table"><summary>${t('表で見る', 'As a table')}</summary><table><thead><tr><th>${t('日付', 'Day')}</th><th>${t('復習', 'Reviews')}</th><th>${t('新規', 'New')}</th></tr></thead><tbody>${f.perDay
        .map((d, i) => `<tr><td>${i === 0 ? t('今日', 'Today') : date(i)}</td><td>${d.reviews}</td><td>${d.fresh}</td></tr>`)
        .join('')}</tbody></table></details>`
    : '';
  $('forecast-note').textContent = cards.length
    ? peak
      ? t(`順調なら1日の復習は平均${average}枚、最多は${date(peakDay)}の${peak}枚です。`, `If reviews go well: about ${average} a day, at most ${peak} on ${date(peakDay)}.`)
      : t('今後30日の復習はまだありません。', 'No reviews in the next 30 days yet.')
    : '';
}

// The scope as the deck sees it: the open map's id counts as "this map".
const scopeOf = (f) => (f.scope === store.currentMap?.id ? 'map' : f.scope);
const isCurrentDeck = (deck) => sameFilters({ ...deck.filters, scope: scopeOf(deck.filters) }, { ...filters(), scope: scopeOf(filters()) });

// Clusters of the deck's first map to pick from: each by its best-connected kanji (the
// filter's value) and its first few kanji, biggest first; one-kanji clusters left out.
function clusterOptions() {
  const g = (state.graphs || [store.graph])[0];
  return g
    .clusters()
    .filter((c) => c.kanji.length > 1)
    .slice(0, 40)
    .map((c) => {
      const hub = [...c.kanji].sort((a, b) => g.children.get(b.id).length - g.children.get(a.id).length)[0];
      const shown = c.kanji.slice(0, 4).map((k) => k.label).join('');
      return { id: hub.id, label: t(`${hub.label}を含む: ${shown}${c.kanji.length > 4 ? '…' : ''}（${c.kanji.length}字・${c.words.length}語）`, `With ${hub.label}: ${shown}${c.kanji.length > 4 ? '…' : ''} (${c.kanji.length} kanji, ${c.words.length} words)`), ids: new Set(c.kanji.map((k) => k.id)) };
    });
}

// Components two or more kanji in the deck's maps share (most shared first), named as
// in the breakdown. null while the breakdown data loads or when it isn't installed.
function componentOptions() {
  const basics = cachedBasics();
  if (!basics) return null;
  return sharedInScope()
    .slice(0, 80)
    .map(({ ch, kanji }) => {
      const info = componentInfo(basics.table, basics.components, ch);
      return { id: ch, label: `${glyph(basics.table, ch)} ${info.ja || info.en || ''}（${kanji.length}）` };
    });
}

function renderDeckPicker() {
  $('deck-list').innerHTML =
    state.decks
      .map(
        (d) => `<span class="deck-chip${isCurrentDeck(d) ? ' active' : ''}"><button type="button" class="deck-chip-name" data-deck-id="${escapeHtml(d.id)}">${escapeHtml(d.name)}</button><button type="button" class="deck-chip-del" data-delete-deck="${escapeHtml(d.id)}" aria-label="${escapeHtml(t(`「${d.name}」を削除`, `Delete "${d.name}"`))}">${icon('close')}</button></span>`
      )
      .join('') + `<button type="button" class="tb-btn deck-save" id="btn-save-deck">${icon('add')}${t('デッキとして保存', 'Save as deck')}</button>`;

  const select = (el, options, value, any) => {
    const opts = options || [];
    const known = !value || opts.some((o) => o.id === value);
    el.innerHTML = `<option value="">${any}</option>${known ? '' : `<option value="${escapeHtml(value)}">${escapeHtml(value.replace(/^k:/, ''))}</option>`}${opts
      .map((o) => `<option value="${escapeHtml(o.id)}">${escapeHtml(o.label)}</option>`)
      .join('')}`;
    el.value = value || '';
  };
  const clusters = clusterOptions();
  // A cluster is chosen by any of its kanji; show it under its hub's option.
  const clusterValue = state.cluster && (clusters.find((c) => c.ids.has(state.cluster))?.id || state.cluster);
  select($('filter-cluster'), clusters, clusterValue, t('すべてのクラスター', 'Any cluster'));
  const components = componentOptions();
  $('component-field').hidden = components === null && !state.component;
  select($('filter-component'), components, state.component, t('すべての部品', 'Any component'));
  document.querySelectorAll('[data-status]').forEach((b) => b.classList.toggle('active', b.dataset.status === state.status));
}

function renderControls() {
  document.querySelectorAll('[data-deck-type]').forEach((b) => b.classList.toggle('active', b.dataset.deckType === state.deckType));
  document.querySelectorAll('[data-dir]').forEach((b) => b.classList.toggle('active', b.dataset.dir === state.direction));
  // A deck saved on another map shows that map as a third choice.
  const scope = scopeOf(state);
  document.querySelectorAll('[data-scope]').forEach((b) => b.classList.toggle('active', b.dataset.scope === scope));
  document.querySelector('[data-scope-other]')?.remove();
  const otherMap = scope !== 'map' && scope !== 'all' ? store.maps.find((m) => m.id === scope) : null;
  if (otherMap) {
    document.querySelector('[data-scope="all"]').insertAdjacentHTML('afterend', `<button type="button" class="seg-btn active" data-scope-other data-scope="${escapeHtml(otherMap.id)}">${escapeHtml(otherMap.name)}</button>`);
  }
  const cram = $('btn-toggle-cram');
  cram.classList.toggle('active', state.practiceAll);
  cram.textContent = state.practiceAll ? t('先取り練習中', 'Practice Ahead: ON') : t('先取り練習', 'Practice Ahead');
  const newInput = $('set-new-per-day');
  const capInput = $('set-review-cap');
  if (document.activeElement !== newInput) newInput.value = state.settings.newPerDay;
  if (document.activeElement !== capInput) capInput.value = state.settings.reviewCap ?? '';
  capInput.placeholder = t('なし', 'None');
  $('set-show-streak').checked = state.settings.showStreak;

  const pills = [{ id: 'all', ja: '全品詞', en: 'All Tags' }, ...GRAMMAR_TAGS];
  $('drill-tag-pills').innerHTML = pills
    .map((p) => `<button type="button" class="tag-pill${(p.id === 'all' ? !state.tags.length : state.tags.includes(p.id)) ? ' active' : ''}" data-dtag="${p.id}">${tr(p)}</button>`)
    .join('');
  renderDeckPicker();

  // The deck in one line (the filters open with Change): the saved deck's name, or the
  // filters.
  const named = state.decks.find(isCurrentDeck);
  const deck = { all: t('すべて', 'All'), word: t('熟語', 'Compounds'), kanji: t('親漢字', 'Primary kanji'), component: t('部品', 'Components') }[state.deckType];
  const dir = state.direction === 'kanji-to-reading' ? t('漢字 → 読み', 'Kanji → Reading') : t('読み → 漢字', 'Reading → Kanji');
  const tag = state.tags.map((id) => ` · ${tr(GRAMMAR_TAGS.find((g) => g.id === id))}`).join('');
  const scopeLabel = scope === 'all' ? t('全マップ', 'All maps') : otherMap?.name || t('このマップ', 'This map');
  const status = state.status === 'all' ? '' : ` · ${statusLabel(state.status)}`;
  const parts = `${scopeLabel} · ${deck} · ${dir}${tag}${status}${state.cluster ? ` · ${state.cluster.slice(2)}…` : ''}${state.component ? ` · ${state.component}` : ''}`;
  $('controls-summary-text').textContent = `${named ? named.name : parts}${state.practiceAll ? ` · ${t('先取り練習', 'Practice ahead')}` : ''}`;
  const cap = state.settings.reviewCap;
  $('settings-summary').textContent = t(`新規 1日${state.settings.newPerDay}枚・復習の上限 ${cap ? `${cap}枚` : 'なし'}`, `${state.settings.newPerDay} new a day · review cap ${cap ?? 'none'}`);

  // In a session: today's progress ("8 / 22 today", every deck, as the daily limits
  // count it). Practice ahead goes past today's share, so it counts its own cards.
  const total = state.done + state.queue.length;
  const today = state.practiceAll ? null : todayProgress(plan());
  const [done, of] = today ? [today.done, today.total] : [state.done, total];
  $('session-progress-fill').style.width = `${of ? Math.round((done / of) * 100) : 100}%`;
  $('session-progress-text').textContent = today ? todayText(today) : t(`${state.done} / ${total} 完了`, `${state.done} / ${total} done`);
  $('btn-restart-session').hidden = !state.done;
}

const statusLabel = (s) => ({ all: t('すべて', 'All'), new: t('未学習', 'New'), due: t('期限', 'Due'), learning: t('学習中', 'Learning'), mastered: t('定着', 'Mastered') })[s];

// Home page or session. The session keeps its state either way.
function showView(view) {
  if (state.view === view) return;
  state.view = view;
  $('drill-home').hidden = view !== 'home';
  $('drill-session').hidden = view !== 'session';
  window.scrollTo(0, 0);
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
        ${summaryHtml()}
        <div class="done-sub">${sub}</div>
        <div class="done-actions">
          ${!empty && !state.practiceAll ? `<button type="button" data-action="cram-now" class="primary-pill-btn">${t('先取り練習を始める', 'Practice Ahead')}</button>` : ''}
          <button type="button" data-action="home" class="tb-btn">${icon('drill')}${t('ホームに戻る', 'Back to home')}</button>
          <button type="button" data-action="open-map" class="tb-btn">${icon('map')}${t('マップを開く', 'Open Map')}</button>
        </div>
      </div>
    </div>`;
}

// The end-of-session summary: cards, right the first time, Agains, new cards, the
// milestones passed and the streak. Nothing before the session's first rating.
function summaryHtml() {
  const s = state.stats;
  if (!s.cards) return '';
  const pct = accuracy(s);
  const items = [
    [t('カード', 'Cards'), s.cards],
    [t('初回で正解', 'Right first time'), `${s.firstTry} (${pct}%)`],
    [t('もう一度', 'Again'), s.again],
    [t('新規', 'New'), s.fresh],
  ];
  const streakLine = streakText();
  const milestones = s.milestones.filter((m) => m.kind !== 'streak' || state.settings.showStreak);
  return `<div class="session-summary">
      <div class="summary-title">${t('このセッション', 'This session')}</div>
      <div class="summary-grid">${items.map(([label, value]) => `<div class="summary-item"><span class="summary-num">${value}</span><span class="summary-label">${label}</span></div>`).join('')}</div>
      ${milestones.length ? `<ul class="summary-milestones">${milestones.map((m) => `<li>${icon('check')}${escapeHtml(milestoneText(m))}</li>`).join('')}</ul>` : ''}
      ${streakLine ? `<p class="summary-streak">${escapeHtml(streakLine)}</p>` : ''}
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

const box = (title, chips) => `<div class="context-box"><div class="context-title">${title}</div><div class="chip-list">${chips}</div></div>`;
const linkChips = (links) => links.map((d) => `<a class="ctx-chip" href="${d.url}" target="_blank" rel="noopener noreferrer">${escapeHtml(d.name)}${icon('external')}</a>`).join('');

// A kanji in scope by its label, from whichever map has it (for a component card's chips).
function kanjiNode(label) {
  for (const g of state.graphs || [store.graph]) {
    const k = g.kanji.get(`k:${label}`);
    if (k) return k;
  }
  return null;
}

// A component card's details: radical number and strokes, the kanji in scope that
// contain it (each opens the kanji pop-up), and where to look it up.
function renderComponentBack(card) {
  const basics = cachedBasics();
  const facts = [card.n ? t(`部首 第${card.n}`, `Radical no. ${card.n}`) : '', card.strokes ? t(`${card.strokes}画`, `${card.strokes} strokes`) : ''].filter(Boolean).join(' · ');
  const kanji = card.kanji.map(kanjiNode).filter(Boolean);
  const target = basics && lookupTarget(basics.table, basics.components, null, card.ch);
  const boxes = [box(t(`この部品を含む漢字 (${kanji.length})`, `Kanji containing it (${kanji.length})`), kanji.map(kanjiChip).join(''))];
  if (target?.links.length) boxes.push(box(t('部品を調べる', 'Look up the component'), linkChips(target.links)));
  return `
    ${facts ? `<div class="answer-radical">${facts}</div>` : ''}
    <div class="context-grid">${boxes.join('')}</div>`;
}

// The 部首 line in a kanji card's details, from the breakdown data. The kanji's detail
// file is usually loaded ahead (preloadDetails); when it isn't, it's loaded now and the
// details redrawn if they're still showing that card.
function radicalLineHtml(card) {
  const basics = cachedBasics();
  if (!basics) return '';
  const detail = cachedDetail(card.label);
  if (detail === undefined) {
    loadDetail(card.label)
      .then(() => {
        if (state.flipped && state.queue[0] === card && cachedDetail(card.label) !== undefined && isDetailsOpen()) renderDetails(card);
      })
      .catch(() => {});
    return '';
  }
  const rad = radicalLine(basics.table, detail);
  if (!rad) return '';
  return `<div class="answer-radical">${t('部首', 'Radical')} <span class="answer-radical-shape" lang="ja">${escapeHtml(rad.shape)}</span> <span lang="ja">${escapeHtml(rad.ja)}</span> · ${escapeHtml(rad.en)}${
    rad.pos ? ` · ${t(rad.pos.ja, rad.pos.en)}` : ''
  }</div>`;
}

// The answer under a revealed card: the reading (or the kanji, Reading → Kanji) and the
// meaning. Everything else is under Details (detailsHtml).
function renderBack(card) {
  if (card.kind === 'component') {
    return `
    <div class="answer-divider"></div>
    <div class="answer-panel">
      <div class="answer-main-row">
        <div class="answer-reading" lang="ja">${escapeHtml(card.name || card.meaning || t('名前未登録', 'No name in the data'))}</div>
        ${card.name && card.meaning ? `<div class="answer-meaning" lang="en">${escapeHtml(card.meaning)}</div>` : ''}
      </div>
    </div>`;
  }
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
      </div>
    </div>`;
}

// A revealed card's details (the Details pop-up): the note, the 部首 line, examples, the
// kanji or compounds around it, where to look it up, and View in map.
function detailsHtml(card) {
  if (card.kind === 'component') return renderComponentBack(card);
  const g = card.graph || store.graph; // context from the map the card came from
  const boxes = [];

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
  boxes.push(box(t('外部辞書', 'Dictionary Lookup'), linkChips(dictionaryLinks(card.label, card.kind))));

  return `
    ${card.notes && state.direction === 'kanji-to-reading' ? `<div class="answer-note">${escapeHtml(card.notes)}</div>` : ''}
    ${card.kind === 'kanji' ? radicalLineHtml(card) : ''}
    ${card.examples?.length ? `<div class="answer-examples">${examplesHtml(card.examples, card.label, { limit: 2 })}</div>` : ''}
    <div class="context-grid">${boxes.join('')}</div>
    <div class="cd-actions"><button type="button" class="jump-map-btn" data-jump-id="${escapeHtml(card.id)}">${icon('map')}${t('マップで確認', 'View in Map')}</button></div>`;
}

const isDetailsOpen = () => $('card-details').classList.contains('open');

// Details for the card showing (after the reveal). Opening it never flips or rates; while
// it's open, the drill's keys wait (D or Escape closes it).
function openDetails() {
  const card = state.queue[0];
  if (!card || !state.flipped) return;
  renderDetails(card);
  openModal('card-details');
  $('card-details').querySelector('[data-close-modal]').focus({ preventScroll: true });
}
function renderDetails(card) {
  const kind = { kanji: t('親漢字', 'Primary Kanji'), word: t('熟語・語彙', 'Compound / Vocab'), component: t('部品', 'Component') }[card.kind];
  $('card-details-title').innerHTML = `<span lang="ja">${escapeHtml(card.label)}</span> · ${escapeHtml(t('詳細', 'Details'))} <span class="srs-state-badge">${escapeHtml(kind)}</span>`;
  $('card-details-body').innerHTML = detailsHtml(card);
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
    card.kind === 'component'
      ? `<div class="prompt-hero" lang="ja">${escapeHtml(card.label)}</div>${hint}`
      : state.direction === 'kanji-to-reading'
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
          <span class="type-badge ${{ kanji: 'primary', word: 'secondary', component: 'component' }[card.kind]}">${{ kanji: t('親漢字', 'Primary Kanji'), word: t('熟語・語彙', 'Compound / Vocab'), component: t('部品', 'Component') }[card.kind]}</span>
          <span class="srs-state-badge">${status}</span>
        </div>
        ${state.flipped ? `<button type="button" class="details-btn" data-action="details" aria-haspopup="dialog">${icon('more')}${t('詳細', 'Details')}<span class="rate-key"> (D)</span></button>` : ''}
      </div>
      <div class="card-center" data-action="flip">${front}</div>
      ${state.flipped ? renderBack(card) : ''}
      ${footer}
    </div>`;
}

function renderAll() {
  renderStatus();
  renderControls();
  renderHome();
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
  closeModal('card-details');
  const first = !state.reviewed.has(card.id);
  const wasNew = isNew(state.srs[keyOf(card)]);
  const before = { ...milestoneCounts(state.srs), streak: streakNow().current };
  state.srs[keyOf(card)] = nextSm2(record(card), quality);
  saveSrs(state.srs, { source: 'drill' });
  logDay(dayOf(Date.now()));
  // Milestones passed by this rating: shown now, and listed in the session's summary.
  const crossed = milestonesCrossed(before, { ...milestoneCounts(state.srs), streak: streakNow().current });
  const shown = crossed.filter((m) => m.kind !== 'streak' || state.settings.showStreak);
  if (shown.length) toast(shown.map(milestoneText).join(' · '));
  state.stats = addRating(state.stats, { quality, first, wasNew, milestones: crossed });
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
  // Component cards and a component family need the breakdown data.
  await loadBasics().catch(() => {});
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
    closeModal('card-details'); // one window at a time: the kanji's replaces the card's
    return openKanjiPopup(pop.dataset.kanjiPop, { graph: card?.graph || store.graph, openInMap: leaveForMap });
  }
  const jump = e.target.closest('[data-jump-id]');
  if (jump) return leaveForMap(jump.dataset.jumpId);
  const r = e.target.closest('[data-rate]');
  if (r) return rate(Number(r.dataset.rate));

  const action = e.target.closest('[data-action]')?.dataset.action;
  if (action === 'flip') return flip();
  if (action === 'details') return openDetails();
  if (action === 'start') return showView('session');
  if (action === 'home') return showView('home');
  if (action === 'cram-now') return refilter({ practiceAll: true }).then(() => showView('session'));
  if (action === 'open-map') return navigate('map');
  if (action === 'spread') return applySettings({ reviewCap: Number(e.target.closest('[data-cap]').dataset.cap) });

  const deck = e.target.closest('[data-deck-type]')?.dataset.deckType;
  if (deck) return refilter({ deckType: deck });
  const dir = e.target.closest('[data-dir]')?.dataset.dir;
  if (dir) return refilter({ direction: dir });
  const tag = e.target.closest('[data-dtag]')?.dataset.dtag;
  if (tag) {
    // Tags pick words (kanji have none): any of the chosen ones.
    const tags = tag === 'all' ? [] : state.tags.includes(tag) ? state.tags.filter((x) => x !== tag) : [...state.tags, tag];
    return refilter({ tags, deckType: tags.length && (state.deckType === 'kanji' || state.deckType === 'component') ? 'word' : state.deckType });
  }
  const status = e.target.closest('[data-status]')?.dataset.status;
  if (status) return refilter({ status });
  const deckId = e.target.closest('[data-deck-id]')?.dataset.deckId;
  if (deckId) {
    closeModal('deck-panel'); // a saved deck is a whole choice
    return applyDeck(state.decks.find((d) => d.id === deckId));
  }
  if (e.target.closest('#btn-change-deck')) return openModal('deck-panel');
  const del = e.target.closest('[data-delete-deck]')?.dataset.deleteDeck;
  if (del) return deleteDeck(del);
  if (e.target.closest('#btn-save-deck')) return saveCurrentDeck();
  const scope = e.target.closest('[data-scope]')?.dataset.scope;
  if (scope) {
    if (scope === 'map' || scope === 'all') localStorage.setItem(SCOPE_KEY, scope);
    // Another map's cluster means nothing here.
    return refilter({ scope, cluster: scope === state.scope ? state.cluster : null });
  }
  if (e.target.closest('#btn-toggle-cram')) return refilter({ practiceAll: !state.practiceAll });
  if (e.target.closest('#btn-restart-session')) return refilter({});
  if (e.target.closest('#btn-drill-home')) return showView('home');
});

// ---------------------------------------------------------------------------
// Decks: saved filters (core/decks.js), on this device
// ---------------------------------------------------------------------------
function applyDeck(deck) {
  if (!deck) return;
  const f = { ...deck.filters, scope: scopeOf(deck.filters) };
  if (f.scope === 'map' || f.scope === 'all') localStorage.setItem(SCOPE_KEY, f.scope);
  return refilter(f);
}

// "This map" is saved as the map's id, so the deck keeps its map when another is open.
function saveCurrentDeck() {
  const named = state.decks.find(isCurrentDeck);
  const name = prompt(t('デッキの名前', 'Name for this deck'), named?.name || '');
  if (!name?.trim()) return;
  const f = filters();
  if (f.scope === 'map') f.scope = store.currentMap?.id || 'map';
  state.decks = saveDecks(addDeck(loadDecks(), name, f));
  renderControls();
}

function deleteDeck(id) {
  const deck = state.decks.find((d) => d.id === id);
  if (!deck || !confirm(t(`デッキ「${deck.name}」を削除しますか？（学習履歴はそのままです）`, `Delete the deck "${deck.name}"? (Progress is kept.)`))) return;
  state.decks = saveDecks(removeDeck(loadDecks(), id));
  renderControls();
}

$('filter-cluster').addEventListener('change', (e) => refilter({ cluster: e.target.value || null }));
$('filter-component').addEventListener('change', (e) => refilter({ component: e.target.value || null }));

// "View in map" (or a compound in the kanji pop-up): the map shows "Back to drill",
// which reopens this session rather than the home page.
function leaveForMap(id) {
  try {
    sessionStorage.setItem(VIEW_KEY, 'session');
  } catch (_) {}
  openInMap(id, { from: 'drill' });
}

// Daily settings: the session keeps its cards and takes on the new limits (more new
// cards join when the limit goes up; unrated ones beyond it leave when it goes down).
function applySettings(patch) {
  state.settings = saveDrillSettings(patch);
  replan();
}
function replan() {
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
$('set-show-streak').addEventListener('change', (e) => applySettings({ showStreak: e.target.checked }));

$('btn-reset-srs').addEventListener('click', () => {
  if (!confirm(t('復習ドリルの学習履歴をすべてリセットしますか？', 'Reset all spaced-repetition review progress?'))) return;
  resetSrs();
  state.srs = {};
  refilter({});
});

document.addEventListener('keydown', (e) => {
  if (state.view !== 'session' || isTyping() || !state.queue.length || e.ctrlKey || e.metaKey || e.altKey) return;
  // D opens a revealed card's details, and closes them again.
  if (e.key === 'd' || e.key === 'D') {
    if (isDetailsOpen()) closeModal('card-details');
    else if (state.flipped && !anyModalOpen()) openDetails();
    else return;
    return e.preventDefault();
  }
  // With a window open (Details, a kanji's details), keys belong to it: no flipping or
  // rating behind it.
  if (anyModalOpen()) return;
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
store.subscribe(({ reason }) => {
  // Another map opened (switcher, another tab): a "this map" session belongs to the old
  // one. A deck on a named map keeps it.
  if (reason === 'switch' && state.scope === 'map') return refilter({ cluster: null });
  refreshDeck();
});
// A deck over other maps sees their edits from another tab (store's own notices cover only
// the open map) when this tab comes back into view.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.scope !== 'map' && state.scope !== store.currentMap?.id) refreshDeck();
});
// Progress changed elsewhere (sync, another tab, an import): new numbers, same session.
onSrsChange(({ source }) => {
  if (source === 'drill') return;
  state.srs = loadSrs();
  renderStatus();
  renderHome();
  if (!state.flipped) renderCard();
});
onPrefsChange(renderAll);
// Saved decks, settings or the day log changed elsewhere (Drive sync, another tab).
onDrillDataChange(({ what, source }) => {
  if (source === 'drill') return;
  if (what === 'decks') {
    state.decks = loadDecks();
    renderControls();
  } else if (what === 'settings') {
    state.settings = loadDrillSettings();
    replan();
  } else renderHome();
});
const saved = loadSession();
if (saved) await resume(saved);
else await refilter({});
// Back from the map: straight to the session. Otherwise the page opens on the home page.
try {
  if (sessionStorage.getItem(VIEW_KEY) === 'session' && saved) showView('session');
  sessionStorage.removeItem(VIEW_KEY);
} catch (_) {}
