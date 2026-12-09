// Inspector section for a kanji: its 部首 (named by shape and position), its components,
// and, for each component, the other kanji in this map that share it. Choosing a
// component sets view.component, which the canvas draws as component links.
//
// The HTML is core/breakdown-view.js, shared with the kanji pop-up on the other pages.
// Rendered synchronously when the data is already loaded (the inspector re-renders on
// every edit), otherwise filled in when it arrives.

import { escapeHtml } from '../../c8/web-core/util.js';
import { kanjiId } from '../../core/graph.js';
import { withBreakdownData, breakdownHtml, lookupLinksHtml, unavailableHtml } from '../../core/breakdown-view.js';

export const BREAKDOWN_SLOT = '<div class="field-group breakdown" id="insp-breakdown" hidden></div>';
// Goes right after the inspector's dictionary links, and is built the same way.
export const RADICAL_LINKS_SLOT = '<div class="field-group radical-links" id="insp-radical-links" hidden></div>';

// Fill the slots for kanji `node`. ctx: { store, view, select, canvas }.
export function fillBreakdown(ctx, node, slot = document.getElementById('insp-breakdown')) {
  if (!slot) return;
  withBreakdownData(
    node.label,
    (basics, detail) => slot.isConnected && render(ctx, node, slot, basics, detail),
    () => {
      if (!slot.isConnected) return;
      slot.innerHTML = unavailableHtml();
      slot.hidden = false;
    }
  );
}

function render(ctx, node, slot, basics, detail) {
  const { store, view } = ctx;
  const html = breakdownHtml(basics, detail, {
    label: node.label,
    labels: [...store.graph.kanji.values()].map((k) => k.label),
    component: view.component,
    familyChip: (l) => `<button type="button" class="kanji-chip" data-jump-node="${escapeHtml(kanjiId(l))}">${escapeHtml(l)}</button>`,
  });
  const linksSlot = document.getElementById('insp-radical-links');
  const links = html ? lookupLinksHtml(basics, detail, view.component) : '';
  if (linksSlot) {
    linksSlot.innerHTML = links;
    linksSlot.hidden = !links;
  }
  slot.innerHTML = html;
  slot.hidden = !html;
  if (!html) return;
  slot.querySelectorAll('[data-component]').forEach((b) =>
    b.addEventListener('click', () => {
      view.component = view.component === b.dataset.component ? null : b.dataset.component;
      ctx.canvas.render();
      fillBreakdown(ctx, node, slot);
    })
  );
  slot.querySelectorAll('[data-jump-node]').forEach((b) => b.addEventListener('click', () => ctx.select(b.dataset.jumpNode, { center: true })));
}
