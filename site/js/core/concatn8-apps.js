// The concatn8 app picker, shared by Avalon, Reibun, Kanji Nexus and Shaberi.
//
// One file, two places. The copy that counts is hosted on concatn8.com (the portfolio
// repo, static/shared/concatn8-apps.js); each app also bundles a copy. Apps call
// mountSharedAppPicker(): it shows the bundled picker at once, then loads the hosted
// copy and swaps it in, so a change deployed to concatn8.com reaches every app within
// minutes (GitHub Pages caches for 10), no app releases needed. Offline, unreachable or
// incompatible, the bundled copy simply stays.
//
// To change the picker: edit the hosted copy, bump C8_REVISION, deploy concatn8.com.
// Refresh the apps' bundled copies at their next releases (they're the fallback).
// Bump C8_PICKER_API only when the options or the returned handle change: apps ignore
// a hosted copy whose API differs from their bundled one, so a breaking change can't
// reach them until each app is released with it.
//
// It needs nothing from the host app (no imports) and brings its own styles, which
// follow the host's theme through the common variables (--bg-surface, --text-main,
// --border-color…) and fall back to sensible colours without them.
//
//   const picker = mountSharedAppPicker(slot, { current: 'avalon', lang: getLang });
//   picker.update();   // after a language change
//
// The button shows the concatn8 badge; the menu lists every app with its emblem
// (the small cut of each app's icon), the current one marked, and a link home.

export const C8_PICKER_API = 1;
export const C8_REVISION = '2026-11-29.1';
export const C8_SHARED_URL = 'https://concatn8.com/shared/concatn8-apps.js';

export const C8_HOME = { url: 'https://concatn8.com/', ja: 'concatn8 のアプリ', en: 'concatn8 apps' };

export const C8_APPS = [
  {
    id: 'avalon',
    ja: 'Avalon',
    en: 'Avalon',
    tag: { ja: '英文を分解して読む', en: 'English sentence breakdown' },
    url: 'https://avalon.concatn8.com/',
    icon: `<svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="c8-avalon-z-av" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c3aed"/><stop offset="1" stop-color="#4c1d95"/></linearGradient></defs><rect width="64" height="64" rx="14" fill="url(#c8-avalon-z-av)"/><path d="M29 21H35V37.5H29Z" fill="#ffffff"/><path d="M21.5 20.5Q32 15 42.5 20.5" fill="none" stroke="#fcd34d" stroke-width="4.4" stroke-linecap="round"/><path d="M32 16.5v-5.5" stroke="#ffffff" stroke-width="4" stroke-linecap="round"/><circle cx="32" cy="7.8" r="3.2" fill="#fcd34d"/><path d="M9 55L13 42.5L20.5 37L30 35.5L41 36.5L49 40.5L55 55Z" fill="#ffffff" stroke="#ffffff" stroke-width="2" stroke-linejoin="round"/><path d="M41 36.5L49 40.5L55 55H44Z" fill="#ddd6fe"/><path d="M29 36h6v3h-6z" fill="#5b21b6" opacity="0.55"/></svg>`,
  },
  {
    id: 'reibun',
    ja: '例文',
    en: 'Reibun',
    tag: { ja: '日本語の文を分解して読む', en: 'Japanese sentence breakdown' },
    url: 'https://reibun.concatn8.com/',
    icon: `<svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="c8-reibun-z-rb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0ea5e9"/><stop offset="1" stop-color="#0369a1"/></linearGradient></defs><rect width="64" height="64" rx="14" fill="url(#c8-reibun-z-rb)"/><g transform="rotate(-4 32 33)"><path d="M18 13h27l6 6v30a5 5 0 0 1-5 5H18a5 5 0 0 1-5-5v-31a5 5 0 0 1 5-5z" fill="#ffffff"/><path d="M22.83 17.28L22.83 12.51L36.15 12.51L36.15 17.28L22.83 17.28ZM25.25 25.38L26.73 20.65L32.71 20.65L32.71 25.38L25.25 25.38ZM24.31 32.12L24.31 32.12L26.65 28Q27.26 28.41 27.9 28.94Q28.55 29.47 29.13 29.98Q29.72 30.5 30.06 30.95L30.06 30.95L27.64 35.53Q27.33 35.04 26.77 34.43Q26.2 33.83 25.56 33.22Q24.91 32.62 24.31 32.12ZM35.62 37.8L35.62 15.47L40.43 15.47L40.43 37.8L35.62 37.8ZM41.68 40.91L41.68 11.79L46.75 11.79L46.75 40.94Q46.75 42.99 46.34 44.14Q45.92 45.3 44.75 45.94L44.75 45.94Q43.61 46.58 41.91 46.79Q40.21 47 37.93 47L37.93 47Q37.78 45.9 37.31 44.33Q36.84 42.76 36.31 41.62L36.31 41.62Q37.74 41.7 39.05 41.72Q40.36 41.74 40.85 41.74L40.85 41.74Q41.3 41.7 41.49 41.53Q41.68 41.36 41.68 40.91L41.68 40.91ZM25.14 14.22L25.14 14.22L30.32 14.94Q29.91 17.62 29.3 20.46Q28.7 23.3 27.83 26.03Q26.96 28.75 25.74 31.18Q24.53 33.6 22.94 35.49L22.94 35.49Q22.6 34.92 22.03 34.19Q21.47 33.45 20.86 32.75Q20.26 32.05 19.76 31.59L19.76 31.59Q21.01 30.04 21.94 27.96Q22.87 25.88 23.49 23.51Q24.12 21.15 24.51 18.76Q24.91 16.38 25.14 14.22ZM30.67 21.68L30.67 20.65L31.61 20.65L32.48 20.5L35.62 21.41Q34.68 30.65 31.84 37.16Q29 43.67 24.61 46.92L24.61 46.92Q24.27 46.28 23.66 45.45Q23.06 44.62 22.41 43.86Q21.77 43.1 21.24 42.68L21.24 42.68Q25.29 39.92 27.62 34.56Q29.95 29.21 30.67 21.68L30.67 21.68ZM18.4 11L18.4 11L23.47 12.51Q22.41 15.85 20.9 19.29Q19.38 22.74 17.59 25.84Q15.79 28.94 13.82 31.25L13.82 31.25Q13.63 30.57 13.18 29.42Q12.72 28.26 12.19 27.09Q11.66 25.91 11.25 25.2L11.25 25.2Q12.72 23.45 14.07 21.18Q15.41 18.91 16.53 16.3Q17.64 13.69 18.4 11ZM15.41 46.92L15.41 22.02L20.33 17.09L20.44 17.17L20.44 46.92L15.41 46.92Z" fill="#0369a1" transform="translate(32 33) scale(0.74) translate(-29 -29)"/><path d="M18.5 9h6.4v13l-3.2-2.8-3.2 2.8z" fill="#fcd34d"/></g></svg>`,
  },
  {
    id: 'kanji-nexus',
    ja: '漢字ネクサス',
    en: 'Kanji Nexus',
    tag: { ja: '漢字と語のつながりマップ', en: 'Maps of kanji and words' },
    url: 'https://kanjinexus.concatn8.com/',
    icon: `<svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="c8-kanji-nexus-z-kn" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b82f6"/><stop offset="1" stop-color="#1e40af"/></linearGradient></defs><rect width="64" height="64" rx="14" fill="url(#c8-kanji-nexus-z-kn)"/><circle cx="32" cy="32" r="22" fill="#ffffff"/><circle cx="32" cy="32" r="19.9" fill="none" stroke="#3b82f6" stroke-width="3.4"/><path fill="#0f172a" d="M20.37 34.85L20.37 32.08L29.41 32.08L29.41 34.85L20.37 34.85ZM16.68 40.19L16.68 37.28L35.32 37.28L35.32 40.19L16.68 40.19ZM24.28 42.52L24.28 36.07L27.57 36.07L27.57 42.62Q27.57 43.8 27.25 44.47Q26.92 45.13 26.03 45.49L26.03 45.49Q25.17 45.83 24.06 45.92Q22.95 46 21.64 46L21.64 46Q21.55 45.54 21.33 44.95Q21.11 44.37 20.85 43.81Q20.58 43.25 20.33 42.83L20.33 42.83Q20.94 42.85 21.64 42.87Q22.34 42.9 22.92 42.9Q23.5 42.9 23.71 42.9L23.71 42.9Q24.05 42.9 24.16 42.81Q24.28 42.73 24.28 42.52L24.28 42.52ZM28.46 32.67L28.46 32.08L29.28 32.08L29.98 31.93L31.95 33.46Q31.27 34.26 30.42 35.08Q29.58 35.9 28.61 36.65Q27.64 37.4 26.58 37.95L26.58 37.95Q26.31 37.57 25.81 37.07Q25.31 36.56 25 36.26L25 36.26Q25.71 35.8 26.39 35.16Q27.07 34.51 27.62 33.85Q28.16 33.18 28.46 32.67L28.46 32.67ZM24.28 30.1L24.28 26L27.57 26L27.57 30.1L24.28 30.1ZM16.68 33.65L16.68 27.86L35.22 27.86L35.22 33.65L32.03 33.65L32.03 30.75L19.7 30.75L19.7 33.65L16.68 33.65Z" transform="translate(32 31.5) scale(1.25) translate(-26 -36)"/><circle cx="47.6" cy="16.4" r="4.4" fill="#fcd34d" stroke="#ffffff" stroke-width="1.6"/></svg>`,
  },
  {
    id: 'shaberi',
    ja: 'しゃべり',
    en: 'Shaberi',
    tag: { ja: '話して覚える日本語', en: 'Japanese speaking practice' },
    url: 'https://shaberi.concatn8.com/',
    icon: `<svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="c8-shaberi-z-sh" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fb7185"/><stop offset="1" stop-color="#be123c"/></linearGradient></defs><rect width="64" height="64" rx="14" fill="url(#c8-shaberi-z-sh)"/><path d="M32 13c-11 0-19 7-19 16 0 5 2.5 9.3 6.6 12.2L18 50l8.6-5.1c1.7.4 3.5.6 5.4.6 11 0 19-7 19-16s-8-16-19-16z" fill="#ffffff"/><path d="M25 33v-6M32 36V22M39 32.5v-5" stroke="#e11d48" stroke-width="4" stroke-linecap="round"/><circle cx="50" cy="12.5" r="4" fill="#fcd34d"/></svg>`,
  },
];

// The concatn8 badge: C+8 in Unbounded, lime plus, in a lime-outlined tile.
export const C8_BADGE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><rect x="0.5" y="0.5" width="63" height="63" rx="14" fill="#f4f5f0" stroke="#d9dccf"/><rect x="6.5" y="6.5" width="51" height="51" rx="7" fill="none" stroke="#84cc16" stroke-width="2.6"/><path fill="#1a1f24" d="M21.98 33L26.18 33Q25.96 34.8 24.93 36.16Q23.9 37.53 22.2 38.28Q20.51 39.03 18.32 39.03L18.32 39.03Q15.95 39.03 14.17 38.15Q12.4 37.27 11.41 35.7Q10.43 34.12 10.43 32L10.43 32Q10.43 29.88 11.41 28.3Q12.4 26.73 14.17 25.85Q15.95 24.97 18.32 24.97L18.32 24.97Q20.51 24.97 22.2 25.72Q23.9 26.47 24.93 27.83Q25.96 29.18 26.18 31L26.18 31L21.98 31Q21.8 30.22 21.32 29.68Q20.85 29.13 20.09 28.83Q19.34 28.54 18.32 28.54L18.32 28.54Q17.17 28.54 16.34 28.95Q15.52 29.36 15.07 30.14Q14.62 30.92 14.62 32L14.62 32Q14.62 33.08 15.07 33.85Q15.52 34.62 16.34 35.04Q17.17 35.46 18.32 35.46L18.32 35.46Q19.34 35.46 20.09 35.18Q20.85 34.91 21.32 34.35Q21.8 33.79 21.98 33L21.98 33Z"/><path fill="#1a1f24" d="M45.71 24.52L45.71 24.52Q49.36 24.52 51.27 25.61Q53.17 26.71 53.17 28.68L53.17 28.68Q53.17 30.4 51.53 31.26Q49.89 32.11 46.97 32L46.97 32L46.97 31.62Q50.1 31.35 51.84 32.27Q53.58 33.18 53.58 35.17L53.58 35.17Q53.58 37.27 51.57 38.38Q49.57 39.48 45.71 39.48L45.71 39.48Q41.85 39.48 39.84 38.38Q37.83 37.27 37.83 35.17L37.83 35.17Q37.83 33.18 39.57 32.27Q41.32 31.35 44.43 31.62L44.43 31.62L44.43 32Q41.51 32.11 39.87 31.26Q38.23 30.4 38.23 28.68L38.23 28.68Q38.23 26.71 40.14 25.61Q42.06 24.52 45.71 24.52ZM45.71 36.14L45.71 36.14Q47.37 36.14 48.23 35.79Q49.09 35.44 49.09 34.75L49.09 34.75Q49.09 34.08 48.23 33.74Q47.37 33.39 45.71 33.39L45.71 33.39Q44.05 33.39 43.19 33.74Q42.33 34.08 42.33 34.75L42.33 34.75Q42.33 35.44 43.19 35.79Q44.05 36.14 45.71 36.14ZM45.71 30.42L45.71 30.42Q46.7 30.42 47.38 30.27Q48.06 30.13 48.41 29.84Q48.76 29.56 48.76 29.14L48.76 29.14Q48.76 28.53 47.98 28.19Q47.2 27.86 45.71 27.86L45.71 27.86Q44.2 27.86 43.42 28.19Q42.64 28.53 42.64 29.14L42.64 29.14Q42.64 29.56 42.99 29.84Q43.34 30.13 44.02 30.27Q44.7 30.42 45.71 30.42Z"/><rect x="27.5" y="30.4" width="9" height="3.2" rx="1" fill="#84cc16"/><rect x="30.4" y="27.5" width="3.2" height="9" rx="1" fill="#84cc16"/></svg>`;

const STYLE_ID = 'c8-picker-style';
const CSS = `
.c8-picker { position: relative; display: inline-flex; }
.c8-trigger {
  display: inline-flex; align-items: center; justify-content: center;
  width: 36px; height: 36px; padding: 0; border-radius: 10px; cursor: pointer;
  border: 1px solid var(--border-color, rgba(15, 23, 42, 0.12));
  background: var(--bg-surface, #ffffff);
  transition: background 0.15s, border-color 0.15s, box-shadow 0.15s;
}
.c8-trigger:hover, .c8-trigger[aria-expanded='true'] { background: var(--bg-elevated, #f1f5f9); }
.c8-trigger:focus-visible { outline: 2px solid var(--accent-primary, #2563eb); outline-offset: 2px; }
.c8-trigger svg { width: 26px; height: 26px; display: block; }
.c8-menu {
  position: absolute; top: calc(100% + 8px); right: 0; z-index: 1000;
  width: 264px; max-width: calc(100vw - 16px); box-sizing: border-box;
  padding: 10px; border-radius: 14px;
  border: 1px solid var(--border-color, rgba(15, 23, 42, 0.12));
  background: var(--bg-surface, #ffffff); color: var(--text-main, #0f172a);
  box-shadow: var(--shadow-lg, 0 14px 34px rgba(15, 23, 42, 0.18));
  display: flex; flex-direction: column; gap: 6px;
  font-family: inherit; text-align: left;
}
.c8-menu[hidden] { display: none; }
.c8-menu-title {
  margin: 2px 4px 4px; font-size: 11px; font-weight: 800; letter-spacing: 0.06em;
  text-transform: uppercase; color: var(--text-muted, #64748b);
}
.c8-app {
  display: flex; align-items: center; gap: 10px; padding: 7px 10px; border-radius: 8px;
  border: 1px solid var(--border-color, rgba(15, 23, 42, 0.12));
  background: var(--bg-surface, #ffffff); color: var(--text-main, #0f172a);
  font: inherit; text-decoration: none; transition: background 0.15s, border-color 0.15s;
}
a.c8-app:hover, a.c8-app:focus-visible { background: var(--bg-elevated, #f1f5f9); outline: none; }
a.c8-app:focus-visible { border-color: var(--accent-primary, #2563eb); }
.c8-app[aria-current='page'] { background: var(--bg-elevated, #f1f5f9); cursor: default; }
.c8-app svg { width: 28px; height: 28px; flex-shrink: 0; display: block; }
.c8-app-text { display: flex; flex-direction: column; gap: 1px; min-width: 0; flex-grow: 1; }
.c8-app-name { font-size: 13px; font-weight: 700; line-height: 1.25; }
.c8-app-tag { font-size: 11px; color: var(--text-muted, #64748b); line-height: 1.3; }
.c8-here {
  font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 999px; white-space: nowrap;
  color: var(--text-muted, #64748b); border: 1px solid var(--border-color, rgba(15, 23, 42, 0.12));
}
.c8-home {
  margin-top: 2px; padding: 6px 4px 2px; font-size: 12px; font-weight: 600;
  color: var(--text-muted, #64748b); text-decoration: none; text-align: center;
}
.c8-home:hover, .c8-home:focus-visible { color: var(--text-main, #0f172a); text-decoration: underline; outline: none; }
`;

// One stylesheet per page, replaced when a different revision (the hosted copy) mounts.
function injectStyle() {
  let el = document.getElementById(STYLE_ID);
  if (el?.dataset.rev === C8_REVISION) return;
  if (!el) {
    el = document.createElement('style');
    el.id = STYLE_ID;
    document.head.appendChild(el);
  }
  el.dataset.rev = C8_REVISION;
  el.textContent = CSS;
}

// The menu hangs from the button's right edge; where the button isn't near the right
// of the screen (a crowded phone header), shift it so it stays 8px inside the viewport.
function keepOnScreen(menu) {
  menu.style.right = '';
  const r = menu.getBoundingClientRect();
  const edge = 8;
  if (r.left < edge) menu.style.right = `${r.left - edge}px`;
  else if (r.right > innerWidth - edge) menu.style.right = `${r.right - (innerWidth - edge)}px`;
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let seq = 0;

// Renders the picker into `slot` (its contents are replaced). Options:
//   current: the host app's id ('avalon' | 'reibun' | 'kanji-nexus' | 'shaberi')
//   lang:    () => 'ja' | 'en', read on every render
export function mountAppPicker(slot, { current = '', lang = () => 'en' } = {}) {
  injectStyle();
  const menuId = `c8-menu-${++seq}`;
  let open = false;

  function render() {
    const ja = lang() === 'ja';
    const pick = (o) => (ja ? o.ja : o.en);
    const rows = C8_APPS.map((app) => {
      const inner = `${app.icon}<span class="c8-app-text"><span class="c8-app-name">${esc(pick(app))}</span><span class="c8-app-tag">${esc(pick(app.tag))}</span></span>`;
      return app.id === current
        ? `<div class="c8-app" aria-current="page">${inner}<span class="c8-here">${ja ? '表示中' : 'Here'}</span></div>`
        : `<a class="c8-app" role="menuitem" href="${esc(app.url)}" target="_blank" rel="noopener">${inner}</a>`;
    }).join('');
    slot.innerHTML = `<div class="c8-picker">
      <button type="button" class="c8-trigger" aria-haspopup="true" aria-expanded="${open}" aria-controls="${menuId}"
        aria-label="${esc(pick(C8_HOME))}" title="${esc(pick(C8_HOME))}">${C8_BADGE}</button>
      <div class="c8-menu" id="${menuId}" role="menu" aria-label="${esc(pick(C8_HOME))}"${open ? '' : ' hidden'}>
        <div class="c8-menu-title">${esc(pick(C8_HOME))}</div>
        ${rows}
        <a class="c8-home" href="${esc(C8_HOME.url)}" target="_blank" rel="noopener">concatn8.com</a>
      </div>
    </div>`;
    slot.querySelector('.c8-trigger').addEventListener('click', () => setOpen(!open, true));
  }

  function setOpen(next, focusFirst = false) {
    open = next;
    const trigger = slot.querySelector('.c8-trigger');
    const menu = slot.querySelector('.c8-menu');
    if (!trigger || !menu) return;
    trigger.setAttribute('aria-expanded', String(open));
    menu.hidden = !open;
    if (open) keepOnScreen(menu);
    if (open && focusFirst) menu.querySelector('a.c8-app')?.focus();
  }

  // Close on a click outside, Escape (focus returns to the button), or picking an app.
  const onDocClick = (e) => open && !slot.contains(e.target) && setOpen(false);
  const onKey = (e) => {
    if (!open) return;
    if (e.key === 'Escape') {
      setOpen(false);
      slot.querySelector('.c8-trigger')?.focus();
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const items = [...slot.querySelectorAll('.c8-menu a')];
    const at = items.indexOf(document.activeElement);
    const next = e.key === 'ArrowDown' ? (at + 1) % items.length : (at - 1 + items.length) % items.length;
    items[next]?.focus();
    e.preventDefault();
  };
  document.addEventListener('click', onDocClick);
  document.addEventListener('keydown', onKey);
  slot.addEventListener('click', (e) => e.target.closest('.c8-menu a') && setOpen(false));

  render();
  return {
    update: render,
    close: () => setOpen(false),
    destroy() {
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKey);
      slot.innerHTML = '';
    },
  };
}

// What the apps call: the bundled picker at once, then the hosted one if it's a
// different revision of the same API. The returned handle keeps working across the swap.
export function mountSharedAppPicker(slot, opts = {}) {
  let picker = mountAppPicker(slot, opts);
  let live = true;
  import(C8_SHARED_URL)
    .then((hosted) => {
      if (!live || hosted.C8_REVISION === C8_REVISION) return;
      if (hosted.C8_PICKER_API !== C8_PICKER_API) {
        console.info(`[concatn8] hosted app picker speaks API ${hosted.C8_PICKER_API}, this app ${C8_PICKER_API}: keeping the bundled one`);
        return;
      }
      picker.destroy();
      picker = hosted.mountAppPicker(slot, opts);
    })
    .catch(() => {}); // offline or unreachable: the bundled picker stays
  return {
    update: () => picker.update(),
    close: () => picker.close(),
    destroy() {
      live = false;
      picker.destroy();
    },
  };
}
