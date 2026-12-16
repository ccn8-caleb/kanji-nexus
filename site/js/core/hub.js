// Kanji Nexus's page shell. The header, tab bar, ⋯ sheet, Data panel frame and version
// footer are the shared concatn8 shell (c8/shell/hub.js; pages, version and credits in
// c8/config.js). This file adds what only Kanji Nexus has: deep links into the map
// (?focus=), "Back to drill", the map switcher, its Data panel blocks (maps, backup,
// sample and reset), the Anki import and the sync plugins.
//
// Every page's entry module starts with:
//   const { source, focusId } = await initPage('map');
//
// To add a mini-app, add it to shell.pages in c8/config.js and create <file> with the
// same header slots. To add a sync/transfer method, add a plugin to js/sync/index.js.

import { store } from './store.js';
import { escapeHtml } from '../c8/web-core/util.js';
import { t } from '../c8/web-core/prefs.js';
import { toast, closeModal, choose } from '../c8/web-core/ui.js';
import { icon } from '../c8/web-core/icons.js';
import { initShell, PAGES, registerDataAction, pluginContext } from '../c8/shell/hub.js';
import plugins from '../sync/index.js';
import { mountSharedAppPicker } from './concatn8-apps.js';
import { watchNewKanji } from './kanji-fill.js';
import { renderMapSwitcher, openManageMaps, openAnkiImport, downloadMap, downloadAllMaps } from './maps-ui.js';

export { PAGES as APPS, registerDataAction, setSyncStatus, refreshDataPanel, openDataPanel } from '../c8/shell/hub.js';

// ---------------------------------------------------------------------------
// Navigation & deep links (?focus=<node id>)
// ---------------------------------------------------------------------------
export function navigate(appId, { focusId, from } = {}) {
  const app = PAGES.find((a) => a.id === appId) || PAGES[0];
  const params = new URLSearchParams();
  if (focusId) params.set('focus', focusId);
  if (from) params.set('from', from);
  location.href = params.size ? `${app.file}?${params}` : app.file;
}

// from: 'drill' → the map shows a "Return to drill" button.
export const openInMap = (nodeId, { from } = {}) => navigate('map', { focusId: nodeId, from });

// ---------------------------------------------------------------------------
// "Return to drill": a map opened from a drill card keeps a button back to the same
// card (the drill saves its session). It lasts while you stay on the map, reloads
// included; opening any other page ends it.
// ---------------------------------------------------------------------------
const RETURN_KEY = 'kanji_nexus_return_to'; // sessionStorage (per tab)
export const DRILL_SESSION_KEY = 'kanji_nexus_drill_session';

function handleReturnTo(appId) {
  const url = new URL(location.href);
  const from = url.searchParams.get('from');
  if (from) {
    url.searchParams.delete('from');
    history.replaceState(null, '', url);
  }
  try {
    if (appId !== 'map') return sessionStorage.removeItem(RETURN_KEY);
    if (from === 'drill') sessionStorage.setItem(RETURN_KEY, 'drill');
    if (sessionStorage.getItem(RETURN_KEY) === 'drill') renderReturnToDrill();
  } catch (_) {}
}

function renderReturnToDrill() {
  let progress = '';
  try {
    const s = JSON.parse(localStorage.getItem(DRILL_SESSION_KEY) || 'null');
    if (s?.queue?.length) progress = ` <span class="return-progress">${s.done} / ${s.done + s.queue.length}</span>`;
  } catch (_) {}
  document.getElementById('return-to-drill')?.remove();
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'return-to-drill';
  btn.className = 'return-to-drill';
  btn.innerHTML = `${icon('drill')}<span>${t('ドリルに戻る', 'Back to drill')}</span>${progress}`;
  btn.addEventListener('click', () => navigate('drill'));
  document.body.appendChild(btn);
}

function consumeFocusId() {
  const url = new URL(location.href);
  const id = url.searchParams.get('focus');
  if (id) {
    url.searchParams.delete('focus');
    history.replaceState(null, '', url);
  }
  return id;
}

// ---------------------------------------------------------------------------
// Data panel: Kanji Nexus's blocks around the shell's sections
// ---------------------------------------------------------------------------
// Loading data: a file with all maps adds each as a new map; a single map (or an old
// backup) asks whether to add it as a new map or replace the open one.
export async function importBundle(parsed, { fallbackName = '', ask = true } = {}) {
  if (parsed?.kind === 'kanji-nexus-workspace' && Array.isArray(parsed.maps)) {
    for (const m of parsed.maps) await store.importAsNewMap(m, m.name, { switchTo: false });
    toast(t(`${parsed.maps.length} 個のマップを追加しました`, `Added ${parsed.maps.length} map(s)`));
    return true;
  }
  const name = parsed?.name || fallbackName || t('インポート', 'Import');
  const choice = ask
    ? await choose({
        title: t('データの読み込み', 'Load data'),
        message: t(`「${name}」をどう読み込みますか？`, `How should "${name}" be loaded?`),
        options: [
          { id: 'new', label: t('新しいマップとして追加', 'Add as a new map'), tone: 'primary' },
          { id: 'replace', label: t(`「${store.currentMap?.name}」を置き換え`, `Replace "${store.currentMap?.name}"`), tone: 'danger' },
        ],
      })
    : 'new';
  if (choice === 'new') {
    await store.importAsNewMap(parsed, name);
    toast(t(`マップ「${store.currentMap.name}」を追加しました`, `Added map "${store.currentMap.name}"`));
  } else if (choice === 'replace') {
    store.importData(parsed);
    toast(t('データを読み込みました（元に戻せます）', 'Data loaded (undo available)'));
  } else return false;
  return true;
}

async function importText(text, opts) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    alert(t('JSONの解析に失敗しました: ', 'Could not parse JSON: ') + err.message);
    return false;
  }
  return importBundle(parsed, opts);
}

// Blocks a plugin adds to the Data panel (the shell's sections hold only buttons):
//   { id, after?, html(), bind(node) }   after: a data action's id; the block goes right
//   below that action's section (else below the backup block). html() '' hides it.
const panelBlocks = [];
export function registerPanelBlock(block) {
  const i = panelBlocks.findIndex((b) => b.id === block.id);
  if (i >= 0) panelBlocks[i] = block;
  else panelBlocks.push(block);
}
function addPanelBlocks(el) {
  for (const block of panelBlocks) {
    const html = block.html();
    if (!html) continue;
    const tpl = document.createElement('template');
    tpl.innerHTML = html.trim();
    const node = tpl.content.firstElementChild;
    const anchor = (block.after && el.querySelector(`[data-hub-action="${block.after}"]`)?.closest('.field-group')) || el.querySelector('#hub-export')?.closest('.field-group');
    if (anchor) anchor.after(node);
    else el.querySelector('.modal-card')?.append(node);
    block.bind?.(node);
  }
}

const dataPanel = {
  note: () => {
    const g = store.graph;
    return t(
      `データはこのブラウザに保存されています。表示中のマップ「${escapeHtml(store.currentMap?.name || '')}」：漢字 ${g.kanji.size}・語彙 ${g.words.size}（全 ${store.maps.length} マップ）。他の端末へ移すにはクラウド同期・転送リンク・バックアップファイルを使ってください。`,
      `Your data lives in this browser. Open map "${escapeHtml(store.currentMap?.name || '')}": ${g.kanji.size} kanji · ${g.words.size} words (${store.maps.length} map(s) in total). Use cloud sync, a transfer link, or a backup file to move it to another device.`
    );
  },
  top: () => `
      <div class="field-group">
        <label class="field-label">${t('バックアップ', 'Backup')}</label>
        <div class="chip-row">
          <button type="button" class="tb-btn primary" id="hub-export">${icon('fileDown')}${t('このマップを保存', 'Download this map')}</button>
          <button type="button" class="tb-btn" id="hub-export-all">${icon('fileDown')}${t('すべてのマップを保存', 'Download all maps')}</button>
          <label class="tb-btn">${icon('fileUp')}${t('ファイルから読込', 'Load .json')}<input type="file" id="hub-import-file" accept=".json,application/json" hidden></label>
          <button type="button" class="tb-btn" id="hub-manage-maps">${icon('map')}${t('マップを管理', 'Manage maps')}</button>
        </div>
      </div>`,
  bottom: () => `
      <div class="field-group">
        <label class="field-label">${t('サンプル・初期化', 'Sample & reset')}</label>
        <div class="chip-row">
          <button type="button" class="tb-btn" id="hub-reset-starter">${icon('reset')}${t('このマップをサンプルに戻す', 'Reset this map to the sample')}</button>
          <button type="button" class="tb-btn danger" id="hub-wipe">${icon('delete')}${t('このマップを空にする', 'Empty this map')}</button>
        </div>
      </div>

      <details class="field-group">
        <summary class="field-label">${t('生JSONを直接編集', 'Edit raw JSON')}</summary>
        <textarea id="hub-json-text" class="field-textarea mono" spellcheck="false"></textarea>
        <div class="modal-actions"><button type="button" class="tb-btn primary" id="hub-json-apply">${t('テキストから適用', 'Apply text')}</button></div>
      </details>`,
  bind(el) {
    addPanelBlocks(el);
    const textArea = el.querySelector('#hub-json-text');
    el.querySelector('details').addEventListener('toggle', (e) => {
      if (e.target.open) textArea.value = store.exportText();
    });
    el.querySelector('#hub-json-apply').addEventListener('click', async () => {
      if (await importText(textArea.value)) closeModal('hub-data-panel');
    });
    el.querySelector('#hub-export').addEventListener('click', () => downloadMap(store.currentMap.id));
    el.querySelector('#hub-export-all').addEventListener('click', downloadAllMaps);
    el.querySelector('#hub-manage-maps').addEventListener('click', () => {
      closeModal('hub-data-panel');
      openManageMaps();
    });
    el.querySelector('#hub-import-file').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (file && (await importText(await file.text(), { fallbackName: file.name.replace(/\.json$/i, '') }))) closeModal('hub-data-panel');
    });
    el.querySelector('#hub-reset-starter').addEventListener('click', async () => {
      if (!confirm(t('このマップをサンプルデータに戻しますか？（元に戻せます）', 'Reset this map to the sample data? (Undo is available.)'))) return;
      try {
        await store.resetToStarter();
        closeModal('hub-data-panel');
        toast(t('サンプルデータを読み込みました', 'Sample data loaded'));
      } catch (err) {
        alert(err.message);
      }
    });
    el.querySelector('#hub-wipe').addEventListener('click', () => {
      if (!confirm(t('このマップの漢字と語彙をすべて消去しますか？', 'Erase all kanji and words in this map?'))) return;
      store.wipe();
      closeModal('hub-data-panel');
      toast(t('データを消去しました', 'All data erased'));
    });
  },
};

// ---------------------------------------------------------------------------
// Page bootstrap
// ---------------------------------------------------------------------------
export async function initPage(appId) {
  initShell(appId, {
    mountPicker: mountSharedAppPicker,
    dataPanel,
    context: { store, registerPanelBlock },
    onRender: () => {
      if (store.currentMap) renderMapSwitcher();
      if (document.getElementById('return-to-drill')) renderReturnToDrill(); // new language
    },
  });

  const source = await store.load();
  watchNewKanji(store); // new kanji with no readings get KANJIDIC2's (core/kanji-fill.js)
  window.KANJI_NEXUS = { ...(window.KANJI_NEXUS || {}), store }; // console/debugging handle
  renderMapSwitcher();
  registerDataAction({ id: 'anki', section: 'import', icon: 'fileUp', ja: 'Ankiデッキを読み込む（.apkg / テキスト）', en: 'Import Anki deck (.apkg / text)', run: ({ closePanel }) => (closePanel(), openAnkiImport()) });
  if (source === 'legacy') toast(t('以前のデータを新しい形式に移行しました', 'Migrated your data to the new format'));
  if (source === 'local') toast(t('データを「マイマップ」に移しました（複数マップに対応）', 'Your data is now the map "マイマップ" (multiple maps supported)'));
  if (source === 'empty') toast(t('サンプルデータを読み込めませんでした', 'Could not load the sample data'));

  for (const plugin of plugins) {
    try {
      await plugin.install?.(pluginContext());
    } catch (err) {
      console.warn(`[hub] plugin ${plugin.id} failed`, err);
    }
  }

  handleReturnTo(appId);
  return { source, focusId: consumeFocusId(), store };
}
