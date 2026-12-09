// Kanji pop-up: a kanji's details in a window over the current page (a bottom sheet on
// phones), so Stats & Index and the SRS drill can show them without leaving the page.
// View-only; "Open in Map" goes to the map, where editing happens.
//
// Shows the readings and notes saved in the map, its compounds there, the 部首・部品
// breakdown (shared with the map inspector: core/breakdown-view.js), and the dictionary
// and radical lookup links. A kanji chosen from a component's family replaces it, with
// Back; a compound opens the map at that word.
//
//   openKanjiPopup('構', { graph, openInMap: (nodeId) => … })
//     graph: the map the kanji is shown from (store.graph, or a drill card's own map);
//     the kanji needn't be in it (no readings, compounds or map button then).
// Built on the shared modals (ui.js): ✕, Escape, the backdrop and a swipe down close it.

import { escapeHtml, joinReadings } from '../c8/web-core/util.js';
import { t, onPrefsChange } from '../c8/web-core/prefs.js';
import { icon } from '../c8/web-core/icons.js';
import { openModal, closeModal } from '../c8/web-core/ui.js';
import { dictionaryLinks } from './constants.js';
import { kanjiId } from './graph.js';
import { withBreakdownData, breakdownHtml, lookupLinksHtml, dictLinksHtml, unavailableHtml } from './breakdown-view.js';

const ID = 'kanji-popup';
let el = null;
// stack: kanji shown, last on top (Back pops); component: the chosen component.
let state = { stack: [], graph: null, openInMap: null, component: null };

export const isKanjiPopupOpen = () => Boolean(el?.classList.contains('open'));

export function openKanjiPopup(label, { graph, openInMap }) {
  build();
  state = { stack: [label], graph, openInMap, component: null };
  render();
  openModal(ID);
  el.querySelector('[data-close-modal]').focus({ preventScroll: true });
}

function build() {
  if (el) return;
  el = document.createElement('div');
  el.className = 'modal-backdrop kanji-popup';
  el.id = ID;
  el.innerHTML = `
    <div class="modal-card wide" role="dialog" aria-modal="true" aria-labelledby="kanji-popup-title">
      <div class="modal-title">
        <span class="kp-title">
          <button type="button" class="icon-btn small kp-back" data-kp="back" hidden>${icon('arrowRight')}</button>
          <span id="kanji-popup-title"></span>
        </span>
        <button type="button" class="icon-btn small" data-close-modal="${ID}">${icon('close')}</button>
      </div>
      <div class="kp-body"></div>
    </div>`;
  document.body.append(el);
  el.addEventListener('click', onClick);
  onPrefsChange(() => isKanjiPopupOpen() && render());
}

function onClick(e) {
  const kp = e.target.closest('[data-kp]')?.dataset.kp;
  if (kp === 'back' && state.stack.length > 1) {
    state.stack.pop();
    state.component = null;
    return render();
  }
  if (kp === 'map') return go(kanjiId(top()));
  const word = e.target.closest('[data-kp-word]')?.dataset.kpWord;
  if (word) return go(word);
  const kanji = e.target.closest('[data-kp-kanji]')?.dataset.kpKanji;
  if (kanji) {
    state.stack.push(kanji);
    state.component = null;
    render();
    el.querySelector('.modal-card').scrollTop = 0;
    return;
  }
  const comp = e.target.closest('[data-component]')?.dataset.component;
  if (comp) {
    state.component = state.component === comp ? null : comp;
    renderBreakdown();
  }
}

const top = () => state.stack[state.stack.length - 1];

function go(nodeId) {
  closeModal(ID);
  state.openInMap?.(nodeId);
}

function render() {
  const label = top();
  const g = state.graph;
  const node = g?.kanji.get(kanjiId(label));
  el.querySelector('#kanji-popup-title').textContent = t('漢字の詳細', 'Kanji details');
  const back = el.querySelector('[data-kp="back"]');
  back.hidden = state.stack.length < 2;
  back.setAttribute('aria-label', t('戻る', 'Back'));
  el.querySelector('[data-close-modal]').setAttribute('aria-label', t('閉じる', 'Close'));

  const on = node ? joinReadings(node.on) : '';
  const kun = node ? joinReadings(node.kun) : '';
  const readings = node
    ? [on && `<span class="kp-reading"><span class="kp-reading-kind">${t('音', 'On')}</span>${escapeHtml(on)}</span>`,
       kun && `<span class="kp-reading"><span class="kp-reading-kind">${t('訓', 'Kun')}</span>${escapeHtml(kun)}</span>`]
        .filter(Boolean)
        .join('') || `<span class="muted">${t('読み未登録', 'No reading saved')}</span>`
    : `<span class="muted">${t('このマップには登録されていません', 'Not in this map')}</span>`;
  const kids = node ? g.children.get(node.id).map((wid) => g.words.get(wid)) : [];

  el.querySelector('.kp-body').innerHTML = `
    <div class="kp-hero">
      <span class="kp-char" lang="ja">${escapeHtml(label)}</span>
      <div class="kp-readings" lang="ja">${readings}</div>
      ${node ? `<button type="button" class="tb-btn primary kp-map" data-kp="map">${icon('map')}${t('マップで開く', 'Open in Map')}</button>` : ''}
    </div>
    ${node?.notes ? `<div class="kp-notes">${escapeHtml(node.notes)}</div>` : ''}
    ${
      kids.length
        ? `<div class="field-group">
            <label class="field-label">${t(`関連する熟語 (${kids.length})`, `Compounds (${kids.length})`)}</label>
            <div class="chip-row">${kids
              .map((w) => `<button type="button" class="kanji-chip" data-kp-word="${escapeHtml(w.id)}">${escapeHtml(w.label)}</button>`)
              .join('')}</div>
          </div>`
        : ''
    }
    <div class="field-group breakdown" data-kp-slot="breakdown" hidden></div>
    <div class="field-group">
      <label class="field-label">${t('辞書で調べる', 'Dictionary Lookup')}</label>
      ${dictLinksHtml(dictionaryLinks(label, 'kanji'))}
    </div>
    <div class="field-group radical-links" data-kp-slot="radical-links" hidden></div>`;
  renderBreakdown();
}

function renderBreakdown() {
  const label = top();
  withBreakdownData(label, (basics, detail) => {
    if (top() !== label) return; // moved on while it loaded
    const labels = state.graph ? [...state.graph.kanji.values()].map((k) => k.label) : [];
    const html = breakdownHtml(basics, detail, {
      label,
      labels,
      component: state.component,
      familyChip: (l) => `<button type="button" class="kanji-chip" data-kp-kanji="${escapeHtml(l)}">${escapeHtml(l)}</button>`,
    });
    const slot = el.querySelector('[data-kp-slot="breakdown"]');
    slot.innerHTML = html;
    slot.hidden = !html;
    const links = html ? lookupLinksHtml(basics, detail, state.component) : '';
    const linksSlot = el.querySelector('[data-kp-slot="radical-links"]');
    linksSlot.innerHTML = links;
    linksSlot.hidden = !links;
  }, () => {
    if (top() !== label) return;
    const slot = el.querySelector('[data-kp-slot="breakdown"]');
    slot.innerHTML = unavailableHtml();
    slot.hidden = false;
  });
}
