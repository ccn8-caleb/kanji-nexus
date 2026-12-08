// Inspector section for a kanji: its 部首 (named by shape and position), its components,
// and, for each component, the other kanji in this map that share it. Choosing a
// component sets view.component, which the canvas draws as component links.
//
// Data: core/kanji-info.js. Rendered synchronously when it's already loaded (the inspector
// re-renders on every edit), otherwise filled in when it arrives.

import { escapeHtml } from '../../c8/web-core/util.js';
import { t } from '../../c8/web-core/prefs.js';
import {
  POSITIONS, radicalInfo, componentInfo, componentsOf, isRadicalComponent, kanjiWith, gradeLabel, glyph,
  loadBasics, cachedBasics, loadDetail, cachedDetail, radicalLinks,
} from '../../core/kanji-info.js';
import { icon } from '../../c8/web-core/icons.js';
import { kanjiId } from '../../core/graph.js';

export const BREAKDOWN_SLOT = '<div class="field-group breakdown" id="insp-breakdown" hidden></div>';
// Goes right after the inspector's dictionary links, and is built the same way.
export const RADICAL_LINKS_SLOT = '<div class="field-group radical-links" id="insp-radical-links" hidden></div>';

// Fill the slot for kanji `node`. ctx: { store, view, select, canvas }.
export function fillBreakdown(ctx, node, slot = document.getElementById('insp-breakdown')) {
  if (!slot) return;
  const basics = cachedBasics();
  const detail = cachedDetail(node.label);
  if (basics !== undefined && detail !== undefined) return render(ctx, node, slot, basics, detail);
  Promise.all([loadBasics(), loadDetail(node.label)])
    .then(([b, d]) => {
      if (slot.isConnected) render(ctx, node, slot, b, d);
    })
    .catch((err) => console.warn('[kanji] breakdown unavailable:', err.message)); // offline, never loaded
}

function render(ctx, node, slot, basics, detail) {
  const { store, view } = ctx;
  const comps = componentsOf(basics?.parts, node.label);
  const linksSlot = document.getElementById('insp-radical-links');
  if (!basics || (!detail && !comps.length)) {
    slot.hidden = true;
    if (linksSlot) linksSlot.hidden = true;
    return;
  }
  const { table, parts, components } = basics;
  const labels = [...store.graph.kanji.values()].map((k) => k.label);
  const rad = radicalInfo(table, detail);
  if (linksSlot) renderRadicalLinks(linksSlot, table, rad);
  const others = (c) => kanjiWith(parts, labels, c).filter((l) => l !== node.label);

  let html = `<label class="field-label">${t('部首・部品', 'Radical & components')}</label>`;

  if (rad) {
    const pos = rad.pos !== null ? POSITIONS[rad.pos] : null;
    const listed = glyph(table, rad.shape) !== rad.ch ? `${rad.ch} · ` : '';
    html += `
      <div class="bd-radical">
        <button type="button" class="bd-shape${view.component === rad.shape ? ' active' : ''}" data-component="${escapeHtml(rad.shape)}"
          data-tip-ja="この部首を含む漢字をマップで表示" data-tip-en="Show kanji in this map with this radical">${escapeHtml(glyph(table, rad.shape))}</button>
        <div class="bd-radical-text">
          <div><span class="bd-name" lang="ja">${escapeHtml(rad.ja)}</span> <span class="bd-en" lang="en">${escapeHtml(rad.en)}</span></div>
          <div class="muted">${t('部首', 'Radical')} ${escapeHtml(listed)}${t(`第${rad.n}`, `no. ${rad.n}`)}${pos ? ` · ${t(pos.ja, pos.en)}` : ''}</div>
        </div>
      </div>`;
  }

  if (comps.length) {
    html += `<div class="chip-row bd-components">${comps
      .map((c) => {
        const info = componentInfo(table, components, c);
        const n = others(c).length;
        const name = t(info.ja || info.en || '', info.en || info.ja || '');
        const cls = `comp-chip${view.component === c ? ' active' : ''}${isRadicalComponent(rad, c) ? ' is-radical' : ''}${n ? '' : ' alone'}`;
        return `<button type="button" class="${cls}" data-component="${escapeHtml(c)}">
          <span class="comp-char">${escapeHtml(glyph(table, c))}</span>${name ? `<span class="comp-name">${escapeHtml(name)}</span>` : ''}${n ? `<span class="comp-count">${n}</span>` : ''}
        </button>`;
      })
      .join('')}</div>`;
  }

  if (detail) {
    const grade = gradeLabel(detail.g);
    const facts = [
      detail.s ? t(`${detail.s}画`, `${detail.s} strokes`) : '',
      grade ? t(grade.ja, grade.en) : '',
      detail.q ? t(`頻度 ${detail.q}位`, `frequency #${detail.q}`) : '',
    ].filter(Boolean);
    if (facts.length) html += `<div class="muted bd-facts">${facts.join(' · ')}</div>`;
    if (detail.m?.length) html += `<div class="bd-meaning" lang="en">${escapeHtml(detail.m.join(', '))}</div>`;
  }

  // The chosen component's family in this map.
  if (view.component && (comps.includes(view.component) || rad?.shape === view.component)) {
    const family = others(view.component);
    const c = glyph(table, view.component);
    html += `
      <div class="bd-family">
        <div class="bd-family-title">${t(`「${escapeHtml(c)}」を含むこのマップの漢字 (${family.length})`, `Kanji in this map with ${escapeHtml(c)} (${family.length})`)}</div>
        <div class="chip-row">${
          family.length
            ? family.map((l) => `<button type="button" class="kanji-chip" data-jump-node="${escapeHtml(kanjiId(l))}">${escapeHtml(l)}</button>`).join('')
            : `<span class="muted">${t('ほかにありません', 'No other kanji in this map')}</span>`
        }</div>
      </div>`;
  }

  slot.innerHTML = html;
  slot.hidden = false;
  slot.querySelectorAll('[data-component]').forEach((b) =>
    b.addEventListener('click', () => {
      view.component = view.component === b.dataset.component ? null : b.dataset.component;
      ctx.canvas.render();
      fillBreakdown(ctx, node, slot);
    })
  );
  slot.querySelectorAll('[data-jump-node]').forEach((b) => b.addEventListener('click', () => ctx.select(b.dataset.jumpNode, { center: true })));
}

// "Look up the radical": the same markup as the inspector's dictionary links.
function renderRadicalLinks(slot, table, rad) {
  const links = radicalLinks(table, rad);
  slot.hidden = !links.length;
  if (!links.length) return;
  slot.innerHTML = `
    <label class="field-label">${t(`部首を調べる（${escapeHtml(glyph(table, rad.shape))} ${escapeHtml(rad.ja)}）`, `Look up the radical (${escapeHtml(glyph(table, rad.shape))} ${escapeHtml(rad.ja)})`)}</label>
    <div class="dict-links">${links
      .map((d) => `<a class="dict-link" href="${escapeHtml(d.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(d.name)}${icon('external')}</a>`)
      .join('')}</div>`;
}
