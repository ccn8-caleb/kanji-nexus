# Kanji Nexus — notes for agents

Static, no-build PWA (vanilla ES modules in `site/`). It's the original of the
concatn8 Japanese apps: Reibun, Avalon and Shaberi copied `site/js/core/` from here.
When changing what's left of it that they share, check whether the same change belongs
in those apps too. The page shell and the service worker are now shared modules (below).

`site/js/c8/` is a copy of a ccn8-caleb/concatn8-modules release (web-core: util, pwa,
prefs, ui, icons; theme: the shared CSS and font; japanese: kana, ime, dict; drive: auth, files, sync; shell: the page shell hub.js; sw: the service worker core). **Never edit it here**: change the module there, release it, and copy
it in with that repository's `tools/vendor.sh site/js/c8`; CI fails on an edited copy
(`tools/check-copy.sh`). `site/js/c8/config.js` is Kanji Nexus's own settings for them (including the nav's pages
and the credits under the version), and
`site/css/brand.css` its colours in the family theme (accent and header stripe; see the
theme reference in concatn8-modules). Styles only Kanji Nexus uses go in
`site/css/app.css` or the page's own stylesheet.

Also follow the AI build rules in the private repository `ccn8-caleb/org-philosophy`
(`ai-build-rules.md`); its `docs/project-conventions.md` holds the branch, version and
changelog conventions this repository shares with the other concatn8 projects. If this
session can't read that repository, say so before starting.

- Code layout, data format, storage keys, and how to add a page or a sync method:
  [README.md](README.md#code-layout). Keep it current in the same change.
- Pages read data from `store.graph` and change it only through
  `store.edit((doc) => ops.…)`, which gives undo, persistence and cross-tab sync.
  Don't write to the doc any other way.
- Tooling is Go (`tools/kanjinexus`), stdlib only. Run `gofmt`, `go vet` and `go test ./...`
  (CI runs all three). The 部首 name table is `tools/kanjinexus/radicals.json`, the one
  hand-edited copy: the build checks it and ships it as `site/kanji/radicals.json`. CI runs
  `go run ./tools/kanjinexus lint` and `fmt -check`; run both after touching
  `site/data`. The Go formatter and the app's serializer must produce identical bytes.
- Unit tests: `node --test tests/*.test.mjs` (CI runs them). They cover the pure
  modules (`schema.js`, `graph.js`, `ops.js`, `srs.js`, `decks.js`, `progress.js`, `drill-sync.js`, `kana.js`, `kanji-info.js`, `kanji-fill.js`, `anki-parse.js`, `cleanup/scan.js`), the
  breakdown's HTML (`breakdown-view.js`, under `tests/dom-stub.mjs`), and check `site/data` is in canonical form. Add a test with every change to those modules.
- Run locally: `docker compose up -d` → http://localhost:8888.
- Deploy: CI stamps the site with `bh static stamp` and checks the changelog with
  `bh static version-check` (ccn8-caleb/build-helpers; `BH_VERSION` in the workflow pins
  the release). To try a stamp locally, run it on a copy of `site/`, never the working tree.
  The check and browser-test steps run through `bh run`, so each job keeps a
  `bh-report-<job>` artifact of what ran; start a new step the same way.
- Browser tests: `tests/c8/browsers/` is a copied concatn8-modules release (never edit
  it; refresh it with that repository's `tools/vendor.sh tests/c8`), and
  `tests/browsers.json` lists the pages, a `ready` selector for each and the steps that
  exercise them (the map and stats steps need the kanji breakdown data, which CI builds
  into the tested copy with `tools/kanji-data.sh`). CI's `browsers` job runs them, once per change (every push to
  development; on master only for code development hasn't already passed), in Chromium, Chrome, Edge, Firefox and
  WebKit on a stamped copy, and the build needs it. When a page or its main action
  changes, update its steps in the same change. How to run them locally and what to do
  when one browser fails: the "Testing in browsers" guide in concatn8-modules.
- Versioning: patch bump per release in `site/js/core/version.js` plus a
  `## [x.y.z] — YYYY-MM-DD — Title` entry in CHANGELOG.md (CI enforces). Minor bumps
  only when the user calls a milestone.
- Branches: feature → `development` (checks only) → `master` (deploys).
- `site/js/core/concatn8-apps.js` (the concatn8 app picker) is a bundled fallback. The
  copy that counts is hosted on concatn8.com (`static/shared/concatn8-apps.js`) and
  loaded at runtime, so picker changes go there (bump `C8_REVISION`), not here. Refresh
  this copy from it at releases. Bump `C8_PICKER_API` only for changes to how apps call
  it.
