// Sync plugin: keeps every map in the user's Google Drive (hidden app folder, scope
// drive.appdata). No server, no account on our side.
//
// Drive layout
//   kanji-nexus-index.json      { version, maps: { id: { name, fileId, updatedAt } }, deleted: { id: time } }
//   kanji-nexus-map-<id>.json   one bundle per map (only changed maps upload)
//   kanji-nexus.json            0.6.0–0.6.2 single file: adopted as the migrated map's file
//   kanji-nexus-srs.json        drill progress { version, resetAt, records }, merged card by
//                               card (later review wins, core/srs.js mergeSrs) — no conflicts
//   kanji-nexus-drill.json      the drill's day log, saved decks and settings, each part
//                               merged as core/drill-sync.js says — no conflicts either
//
// What syncs besides the maps is chosen on each device (core/drill-sync.js: progress on,
// decks and settings off by default); the choices show under the sync buttons.
//
// Flow
//   Connect     click → Google popup (consent the first time) → first sync
//   Auto-sync   while a token is valid: a few seconds after each edit, and when the
//               tab becomes visible again (to pick up changes from other devices)
//   Expired     tokens last ~1h and can't renew without a click; the Data button
//               shows an alert badge and "Sync now" signs in again
//   Conflicts   decided by content (see c8/drive/sync.js); when both sides changed the user
//               chooses which copy wins. Pulling is undoable with Ctrl+Z on the map.
//

import { normalize, bundleText } from '../../core/schema.js';
import { newMapId } from '../../core/store.js';
import { loadSrs, loadSrsMeta, saveSrs, mergeSrs, onSrsChange, onDrillDataChange, loadSettingsRecord, saveDrillSettings } from '../../core/srs.js';
import { loadDecks, loadRemovedDecks, saveDecks } from '../../core/decks.js';
import { loadDays, saveDays } from '../../core/progress.js';
import { loadSyncOptions, saveSyncOptions, mergeDrillData, drillText } from '../../core/drill-sync.js';
import { escapeHtml } from '../../c8/web-core/util.js';
import { choose } from '../../c8/web-core/ui.js';
import { onPrefsChange } from '../../c8/web-core/prefs.js';
import { cachedToken, requestToken, revoke, clearToken, loadGis, AuthError, driveConfigured, isSecureOrigin } from '../../c8/drive/auth.js';
import * as files from '../../c8/drive/files.js';
import { decide, sha256 } from '../../c8/drive/sync.js';

// Drive files (see the layout above).
const LEGACY_FILE = 'kanji-nexus.json'; // 0.6.0–0.6.2: the single synced map
const INDEX_FILE = 'kanji-nexus-index.json'; // list of maps → files
const mapFileName = (id) => `kanji-nexus-map-${id}.json`;
const SRS_FILE = 'kanji-nexus-srs.json'; // drill progress (all maps)
const DRILL_FILE = 'kanji-nexus-drill.json'; // day log, saved decks, drill settings

const STATE_KEY = 'kanji_nexus_gdrive';
const AUTO_SYNC_DELAY_MS = 3000;

// state: { enabled, lastSync, indexFileId, maps: { mapId: { fileId, remoteVersion, baseHash } },
//          srs: { fileId, remoteVersion, hash }, drill: { fileId, remoteVersion, hash } }
// (0.6.x state { fileId, remoteVersion, baseHash } is migrated onto the migrated map.)
function loadState(store) {
  let raw = {};
  try {
    raw = JSON.parse(localStorage.getItem(STATE_KEY) || '{}') || {};
  } catch (_) {}
  const state = { enabled: Boolean(raw.enabled), lastSync: raw.lastSync || 0, indexFileId: raw.indexFileId || null, maps: raw.maps || {}, srs: raw.srs || null, drill: raw.drill || null };
  if (raw.fileId && !raw.maps) {
    const legacyId = store.workspace.legacyMapId || (store.maps.length === 1 ? store.maps[0].id : null);
    if (legacyId) state.maps[legacyId] = { fileId: raw.fileId, remoteVersion: raw.remoteVersion, baseHash: raw.baseHash };
  }
  return state;
}

export function install(ctx) {
  const { store, t, toast, registerDataAction, setSyncStatus } = ctx;
  if (!driveConfigured) return; // not configured for this deployment: show nothing

  if (!isSecureOrigin()) {
    registerDataAction({
      id: 'gdrive-https',
      section: 'sync',
      icon: 'cloud',
      ja: 'Google Drive同期（HTTPSで開く）',
      en: 'Google Drive sync (open over HTTPS)',
      run: () => (location.href = location.href.replace(/^http:/, 'https:')),
    });
    return;
  }

  let state = loadState(store);
  let running = false;
  let again = false;
  let applyingRemote = false;
  let timer = null;
  let untouchedSample = null;
  let pulled = [];

  const save = () => {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
    } catch (_) {}
  };
  const time = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const counts = (doc) => t(`漢字 ${Object.keys(doc.kanji).length}・語彙 ${Object.keys(doc.words).length}`, `${Object.keys(doc.kanji).length} kanji · ${Object.keys(doc.words).length} words`);

  // Remember the last status so it can be re-rendered in the new language.
  let lastStatus = () => setSyncStatus(null);
  const show = (fn) => (...args) => {
    lastStatus = () => fn(...args);
    lastStatus();
  };
  onPrefsChange((what) => what === 'lang' && lastStatus());

  const status = {
    off: () => setSyncStatus(null),
    ok: () => setSyncStatus({ tone: 'ok', detail: t(`Google Driveと同期済み（${time(state.lastSync)}）`, `Synced with Google Drive at ${time(state.lastSync)}`) }),
    busy: () => setSyncStatus({ tone: 'busy', detail: t('同期中…', 'Syncing…') }),
    signIn: () => setSyncStatus({ tone: 'warn', detail: t('ログインの有効期限が切れました。「今すぐ同期」で再開します。', 'Google sign-in expired. Press "Sync now" to continue syncing.') }),
    conflict: () => setSyncStatus({ tone: 'warn', detail: t('同期が保留中です：どちらのデータを残すか選んでください（「今すぐ同期」）。', 'Sync paused: choose which copy to keep ("Sync now").') }),
    error: (err) => setSyncStatus({ tone: 'error', detail: navigator.onLine === false ? t('オフラインです。接続後に再同期します。', 'Offline — will sync when you are back online.') : t(`同期エラー: ${err.message}`, `Sync error: ${err.message}`) }),
  };

  for (const k of Object.keys(status)) status[k] = show(status[k]);

  const docHash = (doc) => sha256(bundleText(normalize(doc))); // content only (not the name)
  const nameOf = (id) => store.maps.find((m) => m.id === id)?.name || '';

  // Returns 'drive' | 'local' | null
  async function askWhichWins(kind, mapName, localDoc, remoteDoc) {
    const local = counts(localDoc);
    const remote = counts(remoteDoc);
    const message =
      kind === 'first'
        ? t(
            `マップ「${mapName}」はGoogle Driveにも既にあります（${remote}）。\nこの端末のデータ（${local}）とは内容が異なります。`,
            `The map "${mapName}" already exists in Google Drive (${remote}).\nIt differs from this device's copy (${local}).`
          )
        : t(
            `マップ「${mapName}」は前回の同期以降、この端末（${local}）とGoogle Drive（${remote}）の両方で変更されました。`,
            `The map "${mapName}" changed both on this device (${local}) and in Google Drive (${remote}) since the last sync.`
          );
    return choose({
      title: t('どちらのデータを使いますか？', 'Which copy should win?'),
      message: message + t('\n\nDriveのデータを使う場合、マップで Ctrl+Z を押すと元に戻せます。', "\n\nIf you use Drive's copy, Ctrl+Z on the map undoes it."),
      options: [
        { id: 'drive', label: t('Driveのデータを使う', "Use Drive's copy"), tone: 'primary' },
        { id: 'local', label: t('この端末のデータでDriveを上書き', "Overwrite Drive with this device's"), tone: 'danger' },
      ],
    });
  }

  // Store changes made by sync itself must not schedule another sync.
  async function quietly(fn) {
    applyingRemote = true;
    try {
      return await fn();
    } finally {
      applyingRemote = false;
    }
  }
  const writeLocal = (id, doc, name) => quietly(() => store.putMapDoc(id, doc, { name }));

  // One map: three-way decision by content (c8/drive/sync.js), like the single-file version.
  // Returns false if a conflict was left unresolved.
  async function syncMap(token, id, entry, index) {
    const mine = state.maps[id] || {};
    const local = store.maps.find((m) => m.id === id);
    const localDoc = local ? await store.getMapDoc(id) : null;
    let meta = entry?.fileId ? await files.getMeta(token, entry.fileId) : null;

    // Not in Drive yet → upload (except an untouched sample when Drive already has maps).
    if (!meta) {
      if (!localDoc) {
        delete index.maps[id];
        return true;
      }
      const ws = store.workspace;
      if (id === ws.sampleMapId && Object.keys(index.maps).length && (await docHash(localDoc)) === ws.sampleHash) {
        untouchedSample = id;
        return true;
      }
      const created = await files.create(token, bundleText(localDoc, { name: local.name }), mapFileName(id));
      state.maps[id] = { fileId: created.id, remoteVersion: String(created.version), baseHash: await docHash(localDoc) };
      index.maps[id] = { name: local.name, fileId: created.id, updatedAt: local.updatedAt };
      return true;
    }

    // Only in Drive → bring it here.
    if (!localDoc) {
      const remote = JSON.parse(await files.download(token, meta.id));
      await writeLocal(id, remote, entry.name || remote.name || 'マップ');
      pulled.push(id);
      state.maps[id] = { fileId: meta.id, remoteVersion: String(meta.version), baseHash: await docHash(remote) };
      return true;
    }

    // Both: decide by content.
    const localHash = await docHash(localDoc);
    let remoteText = null;
    let remoteHash = mine.fileId === meta.id && String(meta.version) === mine.remoteVersion ? mine.baseHash : null;
    if (!remoteHash) {
      remoteText = await files.download(token, meta.id);
      remoteHash = await docHash(JSON.parse(remoteText));
    }
    const record = (m, hash) => (state.maps[id] = { fileId: m.id, remoteVersion: String(m.version), baseHash: hash });
    const pushIt = async () => record(await files.update(token, meta.id, bundleText(localDoc, { name: local.name })), localHash);
    const pullIt = async () => {
      const remote = JSON.parse(remoteText ?? (await files.download(token, meta.id)));
      await writeLocal(id, remote, undefined);
      record(meta, await docHash(remote));
    };
    const action = decide({ localHash, remoteHash, baseHash: mine.fileId === meta.id ? mine.baseHash : null });
    if (action === 'adopt') record(meta, localHash);
    else if (action === 'push') await pushIt();
    else if (action === 'pull') await pullIt();
    else {
      const remoteDoc = normalize(JSON.parse(remoteText ?? (await files.download(token, meta.id))));
      const choice = await askWhichWins(action, local.name, localDoc, remoteDoc);
      if (choice === 'drive') await pullIt();
      else if (choice === 'local') await pushIt();
      else return false;
    }

    // Names: whichever side changed more recently wins.
    if (entry && entry.name && entry.name !== local.name) {
      if ((entry.updatedAt || 0) > (local.updatedAt || 0)) await quietly(() => store.renameMap(id, entry.name));
      else index.maps[id] = { ...entry, name: local.name, updatedAt: local.updatedAt };
    }
    index.maps[id] = { ...(index.maps[id] || entry), name: nameOf(id) || entry?.name, fileId: state.maps[id].fileId, updatedAt: Math.max(entry?.updatedAt || 0, local.updatedAt || 0) };
    return true;
  }

  // Drill progress: one file, merged both ways. Canonical text so equal sets hash equal.
  const REC_FIELDS = ['reps', 'interval', 'ease', 'due', 'lapses', 'at', 'intro', 'imported'];
  const srsText = ({ records, resetAt }) =>
    JSON.stringify({
      version: 1,
      resetAt: resetAt || 0,
      records: Object.fromEntries(
        Object.keys(records)
          .sort()
          .map((id) => [id, Object.fromEntries(REC_FIELDS.filter((f) => records[id][f] !== undefined).map((f) => [f, records[id][f]]))])
      ),
    });

  async function syncSrs(token) {
    const local = { records: loadSrs(), resetAt: loadSrsMeta().resetAt };
    const localText = srsText(local);
    const localHash = await sha256(localText);
    let meta = state.srs?.fileId ? await files.getMeta(token, state.srs.fileId) : null;
    meta ||= await files.findFile(token, SRS_FILE);
    if (meta && state.srs?.fileId === meta.id && String(meta.version) === state.srs.remoteVersion && localHash === state.srs.hash) return; // neither side changed

    let remote = { records: {}, resetAt: 0 };
    if (meta) {
      const r = JSON.parse(await files.download(token, meta.id));
      remote = { records: r.records || {}, resetAt: r.resetAt || 0 };
    }
    const merged = mergeSrs(local, remote);
    const text = srsText(merged);
    if (text !== localText) saveSrs(merged.records, { source: 'sync', resetAt: merged.resetAt });
    let saved = meta;
    if (!meta) saved = await files.create(token, text, SRS_FILE);
    else if (text !== srsText(remote)) {
      saved = await files.update(token, meta.id, text);
      // Version jumped by more than our own write: another device saved at the same
      // moment. Merge again on the next pass so neither device's reviews are lost.
      if (Number(saved.version) > Number(meta.version) + 1) again = true;
    }
    state.srs = { fileId: saved.id, remoteVersion: String(saved.version), hash: await sha256(text) };
  }

  // The day log, saved decks and settings: one file, the chosen parts merged both ways
  // (parts this device doesn't sync are left as Drive has them).
  const localDrill = (opts) => ({
    days: opts.progress ? loadDays() : undefined,
    decks: opts.decks ? { list: loadDecks(), removed: loadRemovedDecks() } : undefined,
    settings: opts.settings ? loadSettingsRecord() : undefined,
  });
  const drillHash = (opts) => sha256(JSON.stringify(opts) + drillText(localDrill(opts)));
  async function syncDrill(token) {
    const opts = loadSyncOptions();
    if (!opts.progress && !opts.decks && !opts.settings) return;
    const localHash = await drillHash(opts);
    let meta = state.drill?.fileId ? await files.getMeta(token, state.drill.fileId) : null;
    meta ||= await files.findFile(token, DRILL_FILE);
    if (meta && state.drill?.fileId === meta.id && String(meta.version) === state.drill.remoteVersion && localHash === state.drill.hash) return; // neither side changed

    const remote = meta ? JSON.parse(await files.download(token, meta.id)) : {};
    const { file, local } = mergeDrillData(localDrill(opts), remote, opts);
    if (local.days) saveDays(local.days, { source: 'sync' });
    if (local.decks) saveDecks(local.decks.list, { removed: local.decks.removed, source: 'sync' });
    if (local.settings) saveDrillSettings(local.settings, { updatedAt: local.settings.updatedAt, source: 'sync' });
    const text = drillText(file);
    let saved = meta;
    if (!meta) saved = await files.create(token, text, DRILL_FILE);
    else if (text !== drillText(remote)) {
      saved = await files.update(token, meta.id, text);
      if (Number(saved.version) > Number(meta.version) + 1) again = true; // saved elsewhere at the same moment
    }
    state.drill = { fileId: saved.id, remoteVersion: String(saved.version), hash: await drillHash(opts) };
  }

  // retry: a click whose cached token Google rejects gets one fresh sign-in.
  async function sync({ interactive = false, retry = true } = {}) {
    if (!state.enabled) return;
    if (running) {
      again = true;
      return;
    }
    running = true;
    let reauth = false;
    try {
      let token = cachedToken();
      if (!token) {
        if (!interactive) return status.signIn();
        token = await requestToken();
      }
      status.busy();
      await store.flush();

      // 1. The index (or a fresh one).
      let idxMeta = state.indexFileId ? await files.getMeta(token, state.indexFileId) : null;
      idxMeta ||= await files.findFile(token, INDEX_FILE);
      const index = idxMeta ? JSON.parse(await files.download(token, idxMeta.id)) : { version: 1, maps: {}, deleted: {} };
      index.maps ||= {};
      index.deleted ||= {};
      const before = JSON.stringify(index);

      // 2. First multi-map sync: adopt the 0.6.x single file.
      if (!idxMeta) {
        const legacy = await files.findFile(token, LEGACY_FILE);
        if (legacy) {
          const mapped = Object.keys(state.maps).find((id) => state.maps[id].fileId === legacy.id);
          const localId = mapped || store.workspace.legacyMapId;
          if (localId && store.maps.some((m) => m.id === localId)) index.maps[localId] = { name: nameOf(localId), fileId: legacy.id, updatedAt: 0 };
          else index.maps[newMapId()] = { name: 'マイマップ', fileId: legacy.id, updatedAt: 0 };
        }
      }

      // 3. Deletions both ways.
      for (const [id, at] of Object.entries(store.workspace.deleted || {})) {
        if (index.maps[id]) {
          await files.remove(token, index.maps[id].fileId).catch(() => {});
          delete index.maps[id];
        }
        index.deleted[id] = Math.max(index.deleted[id] || 0, at);
        delete state.maps[id];
      }
      for (const id of Object.keys(index.deleted)) {
        if (!store.maps.some((m) => m.id === id)) continue;
        // Deleted on another device: follow, unless this device changed it since the last sync.
        const base = state.maps[id]?.baseHash;
        if (base && (await docHash(await store.getMapDoc(id))) === base) {
          await quietly(() => store.deleteMap(id));
          delete state.maps[id];
        } else {
          delete index.deleted[id];
        }
      }

      // 4. Every map, local or remote.
      const ids = [...new Set([...store.maps.map((m) => m.id), ...Object.keys(index.maps)])].filter((id) => !index.deleted[id]);
      let unresolved = false;
      untouchedSample = null;
      pulled = [];
      for (const id of ids) if (!(await syncMap(token, id, index.maps[id], index))) unresolved = true;
      // A new device joining: its untouched sample map gives way to the maps from Drive.
      if (untouchedSample && store.maps.length > 1) {
        await quietly(() => store.deleteMap(untouchedSample, { record: false }));
        // …and a pulled map renamed "名前 (2)" to dodge it gets its own name back.
        for (const id of pulled) if (index.maps[id]?.name && nameOf(id) !== index.maps[id].name) await quietly(() => store.renameMap(id, index.maps[id].name));
      }

      // 5. Drill progress (shared by all maps).
      if (loadSyncOptions().progress) await syncSrs(token);
      await syncDrill(token);

      // 6. Save the index if anything changed.
      if (JSON.stringify(index) !== before) {
        const text = JSON.stringify(index, null, 1);
        const saved = idxMeta ? await files.update(token, idxMeta.id, text) : await files.create(token, text, INDEX_FILE);
        state.indexFileId = saved.id;
      } else if (idxMeta) state.indexFileId = idxMeta.id;
      state.lastSync = Date.now();
      save();
      unresolved ? status.conflict() : status.ok();
    } catch (err) {
      if (err instanceof files.TokenExpiredError) {
        clearToken();
        if (interactive && retry) reauth = true;
        else status.signIn();
      } else if (err instanceof AuthError) {
        if (err.code === 'popup_failed_to_open') toast(t('ポップアップがブロックされました。もう一度押してください。', 'The sign-in popup was blocked — press the button again.'));
        else if (err.code === 'scope_denied') toast(t('Google Driveへのアクセスが許可されませんでした。', 'Google Drive access was not granted.'));
        if (!state.lastSync) disconnectLocal();
        else status.signIn();
      } else {
        console.warn('[gdrive] sync failed', err);
        status.error(err);
      }
    } finally {
      running = false;
      if (reauth) {
        again = false;
        sync({ interactive: true, retry: false });
      } else if (again) {
        again = false;
        sync();
      }
    }
  }

  function disconnectLocal() {
    state = { enabled: false, lastSync: 0, indexFileId: null, maps: {}, srs: null, drill: null };
    save();
    status.off();
    ctx.refreshPanel();
  }

  // ---- Data panel buttons ----
  registerDataAction({
    id: 'gdrive-connect',
    section: 'sync',
    icon: 'cloud',
    ja: 'Google Driveと同期',
    en: 'Sync with Google Drive',
    hidden: () => state.enabled,
    primary: () => true,
    run: async () => {
      state.enabled = true;
      save();
      await sync({ interactive: true });
      ctx.refreshPanel();
    },
  });
  registerDataAction({
    id: 'gdrive-sync',
    section: 'sync',
    icon: 'sync',
    ja: '今すぐ同期',
    en: 'Sync now',
    hidden: () => !state.enabled,
    run: () => sync({ interactive: true }),
  });
  registerDataAction({
    id: 'gdrive-disconnect',
    section: 'sync',
    icon: 'cloudOff',
    ja: '接続を解除',
    en: 'Disconnect',
    hidden: () => !state.enabled,
    run: async () => {
      if (!confirm(t('Google Driveとの同期を解除しますか？（この端末とDriveのデータはどちらも残ります）', 'Stop syncing with Google Drive? (Data stays on this device and in Drive.)'))) return;
      await revoke();
      disconnectLocal();
    },
  });

  // ---- What to sync (below the sync buttons, while syncing) ----
  const PART_LABELS = [
    { id: 'maps', ja: 'マップ（常に同期）', en: 'Maps (always synced)' },
    { id: 'progress', ja: 'ドリルの学習履歴と連続日数', en: 'Drill progress and streak days' },
    { id: 'decks', ja: '保存したデッキ', en: 'Saved decks' },
    { id: 'settings', ja: 'ドリルの設定（1日の新しいカード・復習の上限・連続日数の表示）', en: 'Drill settings (new cards a day, review cap, streak line)' },
  ];
  ctx.registerPanelBlock?.({
    id: 'gdrive-parts',
    after: 'gdrive-sync',
    html: () => {
      if (!state.enabled) return '';
      const opts = loadSyncOptions();
      const box = (p) =>
        `<label class="check-field sync-part"><input type="checkbox" data-sync-part="${p.id}"${p.id === 'maps' || opts[p.id] ? ' checked' : ''}${p.id === 'maps' ? ' disabled' : ''}> ${escapeHtml(t(p.ja, p.en))}</label>`;
      return `
      <div class="field-group" id="gdrive-parts">
        <label class="field-label">${t('Google Driveで同期する内容（この端末）', 'What syncs with Google Drive (this device)')}</label>
        <div class="sync-parts">${PART_LABELS.map(box).join('')}</div>
        <p class="panel-note">${t('オフにしても、この端末とDriveのデータは削除されません。設定を同期すると、すべての端末で同じ1日の上限になります。', 'Turning one off deletes nothing, here or in Drive. With settings synced, every device uses the same daily limits.')}</p>
      </div>`;
    },
    bind: (node) =>
      node.querySelectorAll('[data-sync-part]:not([disabled])').forEach((input) =>
        input.addEventListener('change', () => {
          saveSyncOptions({ [input.dataset.syncPart]: input.checked });
          if (input.checked) sync();
        })
      ),
  });

  // ---- Automatic sync ----
  store.subscribe(({ reason }) => {
    if (!state.enabled || applyingRemote || reason === 'external') return;
    clearTimeout(timer);
    timer = setTimeout(() => sync(), AUTO_SYNC_DELAY_MS);
  });
  // Drill ratings, resets and imports on this tab (other tabs sync their own).
  onSrsChange(({ source }) => {
    if (!state.enabled || source === 'sync' || source === 'other-tab') return;
    clearTimeout(timer);
    timer = setTimeout(() => sync(), AUTO_SYNC_DELAY_MS);
  });
  // Saved decks and settings changed on this tab, when they're synced.
  const PART_OF = { days: 'progress', decks: 'decks', settings: 'settings' };
  onDrillDataChange(({ what, source }) => {
    if (!state.enabled || source === 'sync' || source === 'other-tab' || !loadSyncOptions()[PART_OF[what]]) return;
    clearTimeout(timer);
    timer = setTimeout(() => sync(), AUTO_SYNC_DELAY_MS);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.enabled) sync();
  });
  window.addEventListener('online', () => state.enabled && sync());

  if (state.enabled) {
    loadGis().catch(() => {}); // warm up so a later "Sync now" click opens the popup immediately
    if (cachedToken()) sync(); // not awaited: never delay page start-up
    else status.signIn();
  }
}

export default { id: 'google-drive', install };
