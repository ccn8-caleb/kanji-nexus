// The kanji breakdown as HTML, shared by the map inspector (pages/map/breakdown.js) and the
// kanji pop-up (core/kanji-popup.js): the 部首 (named by shape and position), the
// components with how many other kanji share each, strokes/grade/frequency/meanings, the
// chosen component's family, and the lookup links (about the chosen component, else the
// 部首). Styles: css/app.css.
//
// The caller wires the clicks: [data-component] toggles the chosen component, and each
// family kanji is drawn by familyChip(label), so the inspector can select it on the map
// and the pop-up can swap it in.

import { escapeHtml } from '../c8/web-core/util.js';
import { t } from '../c8/web-core/prefs.js';
import { icon } from '../c8/web-core/icons.js';
import {
  POSITIONS, radicalInfo, componentInfo, componentsOf, isRadicalComponent, kanjiWith, gradeLabel, glyph, lookupTarget,
  loadBasics, cachedBasics, loadDetail, cachedDetail,
} from './kanji-info.js';

// The data for kanji `label`: calls back synchronously when it's already loaded (callers
// re-render often), otherwise once it arrives. got(basics, detail): basics null = not
// installed. failed(): it couldn't be loaded (offline, for a kanji never opened online).
export function withBreakdownData(label, got, failed = () => {}) {
  const basics = cachedBasics();
  const detail = cachedDetail(label);
  if (basics !== undefined && detail !== undefined) return got(basics, detail);
  Promise.all([loadBasics(), loadDetail(label)])
    .then(([b, d]) => got(b, d))
    .catch((err) => {
      console.warn('[kanji] breakdown unavailable:', err.message);
      failed();
    });
}

// HTML inside the breakdown's field group when its data couldn't be loaded.
export const unavailableHtml = () => `
  <label class="field-label">${t('部首・部品', 'Radical & components')}</label>
  <div class="muted bd-unavailable">${t(
    'オフラインのため表示できません。オンラインで一度開いた漢字は、オフラインでも表示されます。',
    "Not available offline. Kanji you've opened once online show here offline too."
  )}</div>`;

// HTML inside the breakdown's field group, or '' when there's nothing to show.
//   label: the kanji; labels: the kanji of the map, for counts and families;
//   component: the chosen component or null; familyChip(label): one family kanji's chip.
export function breakdownHtml(basics, detail, { label, labels, component, familyChip }) {
  const comps = componentsOf(basics?.parts, label);
  if (!basics || (!detail && !comps.length)) return '';
  const { table, parts, components } = basics;
  const rad = radicalInfo(table, detail);
  const others = (c) => kanjiWith(parts, labels, c).filter((l) => l !== label);

  let html = `<label class="field-label">${t('部首・部品', 'Radical & components')}</label>`;

  if (rad) {
    const pos = rad.pos !== null ? POSITIONS[rad.pos] : null;
    const listed = glyph(table, rad.shape) !== rad.ch ? `${rad.ch} · ` : '';
    html += `
      <div class="bd-radical">
        <button type="button" class="bd-shape${component === rad.shape ? ' active' : ''}" data-component="${escapeHtml(rad.shape)}"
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
        const cls = `comp-chip${component === c ? ' active' : ''}${isRadicalComponent(rad, c) ? ' is-radical' : ''}${n ? '' : ' alone'}`;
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
  if (component && (comps.includes(component) || rad?.shape === component)) {
    const family = others(component);
    const c = glyph(table, component);
    html += `
      <div class="bd-family">
        <div class="bd-family-title">${t(`「${escapeHtml(c)}」を含むこのマップの漢字 (${family.length})`, `Kanji in this map with ${escapeHtml(c)} (${family.length})`)}</div>
        <div class="chip-row">${
          family.length ? family.map(familyChip).join('') : `<span class="muted">${t('ほかにありません', 'No other kanji in this map')}</span>`
        }</div>
      </div>`;
  }
  return html;
}

// HTML inside the lookup links' field group (built like the dictionary links), or '':
// links about the component chosen in the breakdown, else about the kanji's 部首.
export function lookupLinksHtml(basics, detail, chosen = null) {
  const table = basics?.table;
  const rad = table ? radicalInfo(table, detail) : null;
  const target = lookupTarget(table, basics?.components, rad, chosen);
  if (!target?.links.length) return '';
  const what = `${escapeHtml(glyph(table, target.shape))}${target.ja ? ` ${escapeHtml(target.ja)}` : ''}`;
  const isRadical = target.kind === 'radical' && target.n === rad?.n;
  const title = isRadical ? t(`部首を調べる（${what}）`, `Look up the radical (${what})`) : t(`部品を調べる（${what}）`, `Look up the component (${what})`);
  return `
    <label class="field-label">${title}</label>
    <div class="dict-links">${target.links
      .map((d) => `<a class="dict-link" href="${escapeHtml(d.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(d.name)}${icon('external')}</a>`)
      .join('')}</div>`;
}

// Dictionary links for a kanji or word: the same markup as the inspector's.
export function dictLinksHtml(links) {
  return `<div class="dict-links">${links
    .map((d) => `<a class="dict-link" href="${escapeHtml(d.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(d.name)}${icon('external')}</a>`)
    .join('')}</div>`;
}
