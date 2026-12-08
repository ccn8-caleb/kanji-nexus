// How each browser reports a request that failed, for the smoke tests' error watch
// (smoke.spec.mjs). Kept apart from the spec so it can be tested under Node
// (tests/browsers.test.mjs).

// The wording of a failed request: Chromium, Firefox, WebKit.
//   * "ServiceWorker intercepted the request…" is Firefox's message when a page is left
//     while its worker is still loading a file through the service worker (the load is
//     cancelled): found on Avalon 2026-12-01, where Breakdown itself works offline.
//   * "<API> cannot load <url>." is WebKit's: "Fetch API cannot load", "XMLHttpRequest
//     cannot load", "EventSource cannot load", with the reason after it when there is
//     one ("due to access control checks."). Found on Kanji Nexus 2026-12-08: offline,
//     a kanji pop-up asked for a detail file that was never cached.
export const FAILED_LOAD =
  /Failed to load resource|ERR_INTERNET_DISCONNECTED|ERR_TUNNEL|Failed to fetch|NetworkError|network|Load failed|(?:Fetch API|XMLHttpRequest|EventSource) cannot load|access control checks|ServiceWorker intercepted the request/i;

// The full text of a page error. In WebKit, Playwright reports the page's console
// errors as page errors, splitting the line at its first ":" into name and message, so
// "Fetch API cannot load http://localhost/a.json." arrives as name "Fetch API cannot
// load http", message "/localhost/a.json." and the original line as the start of the
// stack. Reading all three finds the wording wherever it ended up.
export const pageErrorText = (err) => [String(err), err?.stack || ''].join('\n');

export const isFailedLoad = (text) => FAILED_LOAD.test(text);
