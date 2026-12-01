// Kanji Nexus's service worker: the shared concatn8 one (js/c8/sw/core.js),
// network-first with an offline cache. Cross-origin requests (Google sign-in, Drive API)
// are never touched.
//
// CI replaces VERSION and PRECACHE at deploy time (`bh static stamp`). Locally they stay
// as below and pages are cached as they are visited.

const VERSION = 'dev';
const PRECACHE = [];
importScripts('js/c8/sw/core.js');
c8ServiceWorker({ name: 'kanji-nexus', version: VERSION, precache: PRECACHE });
