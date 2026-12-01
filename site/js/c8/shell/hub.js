// The page shell every concatn8 app page shares: the nav (pills in the header, a tab
// bar on phones), language and theme controls, the ⋯ sheet, the app picker, the Data
// panel's frame (sync status, actions that plugins register) and the version footer
// with its one-time "updated" notice. Taken from Kanji Nexus 0.6.10, where Reibun and
// Avalon had copies.
//
// What the shell shows comes from config.shell (name, pages, version, credits). What
// only the app knows (its data, its picker copy) comes from initShell's options. A page
// needs <div id="nexus-hub-slot"></div> and <div id="nexus-hub-controls"></div> in its
// header, and its entry module starts with:
//
//   initShell('breakdown', { mountPicker, dataPanel });

import config from '../config.js';
import { t, tr, isEn, setLang, getLang, toggleTheme, onPrefsChange, applyStaticText } from '../web-core/prefs.js';
import { toast, openModal, closeModal, initTooltips } from '../web-core/ui.js';
import { registerServiceWorker, installAvailable, promptInstall, onInstallAvailable } from '../web-core/pwa.js';
import { icon, hydrateIcons } from '../web-core/icons.js';
import { escapeHtml } from '../web-core/util.js';

// config.shell = { name, pickerId, pages: [{ id, ja, en, tipJa, tipEn, file, icon }],
//   version: { app, build, date, changelog }, credits?: [{ ja, en, html }] }
const shell = config.shell;
if (
  typeof shell?.name !== 'string' ||
  typeof shell.pickerId !== 'string' ||
  !Array.isArray(shell.pages) ||
  !shell.pages.length ||
  typeof shell.version?.app !== 'string' ||
  typeof shell.version.build !== 'string' ||
  typeof shell.version.changelog !== 'string' ||
  typeof config.storagePrefix !== 'string'
) {
  throw new Error('[c8 shell] config.js needs storagePrefix and shell: { name, pickerId, pages, version: { app, build, date, changelog } }');
}

/** The app's pages, as config.shell.pages lists them. */
export const PAGES = shell.pages;

let currentPage = null;
let options = {};

// ---------------------------------------------------------------------------
// Version
// ---------------------------------------------------------------------------

/** "v0.2.0 · build e9a6960 · 2026-11-25", or "v0.2.0 · dev build" when running locally. */
export function versionLabel() {
  const { app, build, date } = shell.version;
  if (build === 'dev') return `v${app} · dev build`;
  return `v${app} · build ${build.slice(0, 7)}${date ? ` · ${date}` : ''}`;
}

function versionFooter() {
  const credits = (shell.credits || []).map((c) => `<br>${tr(c)}: ${c.html}`).join('');
  return `<div class="app-version">${escapeHtml(shell.name)} ${versionLabel()} · <a href="${shell.version.changelog}" target="_blank" rel="noopener noreferrer">${t('変更履歴', 'Changelog')}</a>${credits}</div>`;
}

const SEEN_VERSION_KEY = `${config.storagePrefix}_seen_version`;

// A console handle (window.REIBUN_VERSION), and a toast the first time a new version runs.
function announceUpdate() {
  const { app, build, changelog } = shell.version;
  window[`${config.storagePrefix.toUpperCase()}_VERSION`] = { version: app, build };
  console.info(`${shell.name} ${versionLabel()}`);
  if (build === 'dev') return;
  let previous = null;
  try {
    previous = localStorage.getItem(SEEN_VERSION_KEY);
    localStorage.setItem(SEEN_VERSION_KEY, app);
  } catch (_) {}
  // First visit ever: nothing to announce. Only a change of app version is news.
  if (previous && previous !== app) {
    toast(t(`v${app} に更新されました`, `Updated to v${app}`), {
      action: { label: t('変更点', "What's new"), run: () => window.open(changelog, '_blank', 'noopener') },
    });
  }
}

// ---------------------------------------------------------------------------
// Header: nav pills into #nexus-hub-slot, controls into #nexus-hub-controls
// ---------------------------------------------------------------------------

function renderNav() {
  const slot = document.getElementById('nexus-hub-slot');
  if (!slot) return;
  slot.innerHTML = `<nav class="hub-nav" aria-label="${escapeHtml(shell.name)}">${PAGES.map((page) => {
    const active = page.id === currentPage;
    return `<a class="hub-pill${active ? ' active' : ''}" href="${page.file}" ${active ? 'aria-current="page"' : ''}
      data-tip-ja="${page.tipJa}" data-tip-en="${page.tipEn}" aria-label="${tr(page)}">${icon(page.icon)}<span class="hub-pill-label">${tr(page)}</span></a>`;
  }).join('')}</nav>`;
  renderTabbar();
}

// Phones: navigation lives in a bottom tab bar; Data, language and theme in the ⋯ sheet.
function renderTabbar() {
  let bar = document.getElementById('hub-tabbar');
  if (!bar) {
    bar = document.createElement('nav');
    bar.id = 'hub-tabbar';
    bar.className = 'hub-tabbar';
    bar.setAttribute('aria-label', shell.name);
    document.body.appendChild(bar);
    bar.addEventListener('click', (e) => e.target.closest('#hub-tab-more') && openMoreSheet());
  }
  bar.innerHTML =
    PAGES.map((page) => {
      const active = page.id === currentPage;
      return `<a class="hub-tab${active ? ' active' : ''}" href="${page.file}" ${active ? 'aria-current="page"' : ''}>
        <span class="hub-tab-icon">${icon(page.icon)}</span><span class="hub-tab-label">${tr(page)}</span></a>`;
    }).join('') +
    `<button type="button" class="hub-tab" id="hub-tab-more" aria-label="${t('その他', 'More')}">
       <span class="hub-tab-icon">${icon('more')}</span><span class="hub-tab-label">${t('その他', 'More')}</span></button>`;
  renderBadge();
}

function openMoreSheet() {
  let el = document.getElementById('hub-more-sheet');
  if (!el) {
    el = document.createElement('div');
    el.className = 'modal-backdrop';
    el.id = 'hub-more-sheet';
    document.body.appendChild(el);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-more]');
      if (!b) return;
      const what = b.dataset.more;
      if (what === 'data') {
        closeModal('hub-more-sheet');
        openDataPanel();
      } else if (what === 'theme') toggleTheme();
      else if (what === 'ja' || what === 'en') setLang(what);
      else if (what === 'install') promptInstall().then(() => closeModal('hub-more-sheet'));
      if (what !== 'data' && what !== 'install') openMoreSheet(); // re-render state
    });
  }
  el.innerHTML = `
    <div class="modal-card">
      <div class="modal-title"><span>${t('その他', 'More')}</span><button type="button" class="icon-btn small" data-close-modal="hub-more-sheet" aria-label="Close">${icon('close')}</button></div>
      <div class="menu-list">
        <button type="button" class="menu-row" data-more="data"><span class="row-label">${icon('data')}${t('データ・同期・バックアップ', 'Data, sync & backup')}</span>${badgeHtml()}</button>
        <div class="menu-row static"><span class="row-label">${icon('language')}${t('表示言語', 'Language')}</span>
          <div class="lang-switch"><button type="button" data-more="ja" class="${getLang() === 'ja' ? 'active' : ''}">日本語</button><button type="button" data-more="en" class="${getLang() === 'en' ? 'active' : ''}">EN</button></div>
        </div>
        <button type="button" class="menu-row" data-more="theme"><span class="row-label">${icon('theme')}${t('ライト/ダーク切替', 'Light / dark theme')}</span></button>
        ${installAvailable() ? `<button type="button" class="menu-row" data-more="install"><span class="row-label">${icon('install')}${t('ホーム画面に追加', 'Install app')}</span></button>` : ''}
      </div>
      ${versionFooter()}
    </div>`;
  openModal('hub-more-sheet');
}

let appPicker = null;

function renderControls() {
  const slot = document.getElementById('nexus-hub-controls');
  if (!slot) return;
  slot.innerHTML = `
    <span class="hub-apps" id="hub-apps"></span>
    <button type="button" class="tb-btn wide-only" id="hub-btn-data" data-tip-ja="同期・バックアップ・リセット" data-tip-en="Sync, backup & reset">${icon('data')}<span>${t('データ', 'Data')}</span></button>
    <div class="lang-switch wide-only" data-tip-ja="表示言語切替" data-tip-en="Switch Interface Language">
      <button type="button" data-set-lang="ja" class="${getLang() === 'ja' ? 'active' : ''}">日本語</button>
      <button type="button" data-set-lang="en" class="${getLang() === 'en' ? 'active' : ''}">EN</button>
    </div>
    <button type="button" class="icon-btn wide-only" id="hub-btn-theme" aria-label="Theme" data-tip-ja="ライト/ダークテーマ切替" data-tip-en="Toggle Light / Dark Theme">${icon('theme')}</button>
    <button type="button" class="icon-btn narrow-only" id="hub-btn-more" aria-label="${t('その他', 'More')}" data-tip-ja="データ・言語・テーマ" data-tip-en="Data, language & theme">${icon('more')}</button>`;
  slot.querySelector('#hub-btn-data').addEventListener('click', openDataPanel);
  renderBadge();
  slot.querySelector('#hub-btn-theme').addEventListener('click', toggleTheme);
  slot.querySelector('#hub-btn-more').addEventListener('click', openMoreSheet);
  slot.querySelectorAll('[data-set-lang]').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.setLang)));
  appPicker?.destroy?.(); // the header is re-rendered on language changes
  appPicker = options.mountPicker?.(slot.querySelector('#hub-apps'), { current: shell.pickerId, lang: getLang }) || null;
}

// ---------------------------------------------------------------------------
// Data panel
// ---------------------------------------------------------------------------
// Pages and plugins add buttons to its sections:
//   { id, section: 'sync' | 'import' | 'transfer' | 'tools', ja, en, icon?, run(ctx),
//     label?(): string,     // dynamic text instead of ja/en
//     hidden?(): boolean,   // e.g. "Disconnect" only while connected
//     primary?(): boolean }
const dataActions = [];

/** Adds a button to the Data panel. A section with no visible buttons isn't shown. */
export function registerDataAction(action) {
  dataActions.push(action);
}

const SECTIONS = [
  { id: 'sync', ja: 'クラウド同期', en: 'Cloud sync' },
  { id: 'import', ja: 'インポート', en: 'Import' },
  { id: 'transfer', ja: '端末間の転送', en: 'Move to another device' },
  { id: 'tools', ja: 'メンテナンス', en: 'Maintenance' },
];

// Sync status on the Data button (badge) and in the panel (detail).
let syncStatus = null;

/** { tone: 'ok' | 'busy' | 'warn' | 'error', detail } or null to clear. */
export function setSyncStatus(status) {
  syncStatus = status;
  renderBadge();
  refreshDataPanel();
}

// Status icon per tone: synced, syncing (spins), needs attention, error or offline.
const BADGE_ICONS = { ok: 'cloudOk', busy: 'loading', warn: 'alert', error: 'cloudOff' };
function badgeHtml() {
  if (!syncStatus?.tone) return '';
  return `<span class="sync-badge ${syncStatus.tone}" data-state="${syncStatus.tone}" title="${(syncStatus.detail || '').replace(/"/g, '&quot;')}">${icon(BADGE_ICONS[syncStatus.tone] || 'cloud')}</span>`;
}
function renderBadge() {
  for (const id of ['hub-btn-data', 'hub-tab-more', 'hub-btn-more']) {
    const btn = document.getElementById(id);
    if (!btn) continue;
    btn.querySelector('.sync-badge')?.remove();
    btn.insertAdjacentHTML('beforeend', badgeHtml());
  }
}

/** Re-renders the Data panel if it's open (after a plugin's state changed). */
export function refreshDataPanel() {
  if (document.getElementById('hub-data-panel')?.classList.contains('open')) openDataPanel();
}

/** What a data action's run() and a sync plugin's install() receive, plus the app's own fields. */
export function pluginContext(extra = {}) {
  return {
    toast,
    t,
    isEn,
    closePanel: () => closeModal('hub-data-panel'),
    refreshPanel: refreshDataPanel,
    setSyncStatus,
    registerDataAction,
    ...options.context,
    ...extra,
  };
}

const visibleActions = (section) => dataActions.filter((a) => a.section === section && !a.hidden?.());

function sectionHtml(section) {
  const actions = visibleActions(section.id);
  if (!actions.length) return '';
  const detail = section.id === 'sync' && syncStatus?.detail ? `<p class="panel-note sync-detail ${syncStatus.tone || ''}">${syncStatus.detail}</p>` : '';
  const buttons = actions
    .map((a) => `<button type="button" class="tb-btn${a.primary?.() ? ' primary' : ''}" data-hub-action="${a.id}">${a.icon ? icon(a.icon) : ''}${a.label ? a.label() : tr(a)}</button>`)
    .join('');
  return `
      <div class="field-group">
        <label class="field-label">${tr(section)}</label>
        ${detail}
        <div class="chip-row">${buttons}</div>
      </div>`;
}

/**
 * Opens the Data panel: the app's note and top blocks (options.dataPanel.note() and
 * top()), the registered actions by section, the app's bottom blocks (bottom()), then
 * the version footer. options.dataPanel.bind(panel) wires the app's own buttons.
 */
export function openDataPanel() {
  const panel = options.dataPanel || {};
  let el = document.getElementById('hub-data-panel');
  if (!el) {
    el = document.createElement('div');
    el.className = 'modal-backdrop';
    el.id = 'hub-data-panel';
    document.body.appendChild(el);
  }
  el.innerHTML = `
    <div class="modal-card wide">
      <div class="modal-title">
        <span class="title-with-icon">${icon('data')}${t('データ管理', 'Your Data')}</span>
        <button type="button" class="icon-btn small" data-close-modal="hub-data-panel" aria-label="Close">${icon('close')}</button>
      </div>
      ${panel.note ? `<p class="panel-note">${panel.note()}</p>` : ''}
      ${panel.top?.() || ''}
      ${SECTIONS.map(sectionHtml).join('')}
      ${panel.bottom?.() || ''}
      ${versionFooter()}
    </div>`;
  panel.bind?.(el);
  el.querySelectorAll('[data-hub-action]').forEach((btn) => {
    const action = dataActions.find((a) => a.id === btn.dataset.hubAction);
    // run() may be async; errors are the action's to report.
    btn.addEventListener('click', () => action.run(pluginContext()));
  });
  openModal('hub-data-panel');
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

/**
 * Draws the shell for one page and starts the service worker and update notice.
 *   pageId              which entry of config.shell.pages is current
 *   options.mountPicker (slot, { current, lang }) → { destroy }: the app's copy of
 *                       concatn8-apps.js's mountSharedAppPicker
 *   options.dataPanel   { note(), top(), bottom(), bind(panel) }: the app's own blocks
 *   options.context     fields added to every plugin context (say, the app's store)
 *   options.onRender    called after each render (first draw and language changes)
 */
export function initShell(pageId, opts = {}) {
  currentPage = pageId;
  options = opts;
  const render = () => {
    renderNav();
    renderControls();
    applyStaticText();
    hydrateIcons();
    options.onRender?.();
  };
  render();
  onPrefsChange((what) => what === 'lang' && render());
  onInstallAvailable(() => document.getElementById('hub-more-sheet')?.classList.contains('open') && openMoreSheet());
  initTooltips();
  registerServiceWorker();
  announceUpdate();
}
