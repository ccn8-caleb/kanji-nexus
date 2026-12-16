# Changelog

Versions follow [semver](https://semver.org/). The version lives in
`site/js/core/version.js`; every release needs an entry here (CI checks it). Each
deploy also carries a build id (commit hash), shown next to the version in the app.

**Numbering (from 0.6.0):** every release bumps the patch number (0.6.1, 0.6.2, …,
0.6.15 is fine). The minor number only moves for a milestone called out on purpose.

## [0.8.4] — 2026-12-16 — Every reading for new kanji

### Added

- **New kanji get every reading KANJIDIC2 lists.** A kanji that comes in with no readings (added by hand, created with a word, imported from Anki into a new or the open map, made by the clean-up from a one-kanji word) is filled with all of KANJIDIC2's on and kun readings, as part of the edit that added it, so one Undo takes both back. Readings you typed or your deck brought are never replaced. Adding never waits: without the kanji data the kanji stays empty for the clean-up.
- **The map's kanji panel offers KANJIDIC2's readings** a kanji doesn't have yet, as chips to add.

### Changed

- **Clean up this map takes kanji readings only from KANJIDIC2.** The guess from the map's words (half of a two-kanji word's reading) is gone from the clean-up and the kanji panel: it was too often wrong.

### Fixed

- **The drill no longer shows a kanji without readings when another map has them.** With all maps in the deck, a kanji in several maps came from the open map even when its copy there was empty; now the first copy with readings wins.
- **A drill deck over other maps catches up** with edits made to them in another tab when you come back to it.

## [0.8.3] — 2026-12-16 — Kanji readings from KANJIDIC2

### Added

- **Clean up this map suggests KANJIDIC2's readings** for kanji that have none, even when no word in the map uses the kanji. They're ticked to apply. Where the map's words also suggest readings (a guess, as before, and not ticked), each kanji offers both and you pick one.
- **The kanji data carries KANJIDIC2's on and kun readings** (`o` and `k` in each kanji's details), built at deploy time with the rest of the kanji breakdown. The detail files grow by about 60%; the app still only fetches the ones it needs.

### Changed

- **The clean-up says what it couldn't check:** when the dictionary or the kanji data isn't installed, and how many words or kanji it couldn't look up because the data couldn't be reached (offline). Before, a word whose lookup failed offline was left out without a word.

## [0.8.2] — 2026-12-16 — A quieter drill

### Changed

- **The card shows only the answer after the reveal:** the kanji or word, its reading and meaning, the tags and the rating buttons. The rest (the 部首 line, notes, examples, Connected Compounds, Constituent Kanji, the dictionary links and **View in Map**) is under **Details**, a window over the card (a bottom sheet on phones). Opening Details never flips or rates the card, and the rating keys wait until it's closed. **D** opens and closes it; Escape closes it too.
- **The drill's home page leads with today's goal and Start.** The numbers sit on one line under it.
- **The deck is one line** ("This map · All · Kanji → Reading") with **Change**, which opens every filter, the saved decks and **Practice ahead** in one panel (a bottom sheet on phones).
- **What's ahead and Settings are folded** until you open them, each with a one-line summary showing. Nothing was removed.

## [0.8.1] — 2026-12-16 — Choose what syncs

### Added

- **Choose what syncs with Google Drive:** while syncing, the 💾 panel lists what syncs besides the maps, chosen on each device: **drill progress and streak days** (on, as before), **saved decks** and **drill settings** (both off until you tick them). Turning one off stops syncing it and deletes nothing, on the device or in Drive.
- **Saved decks sync** when chosen, merged deck by deck: when both devices changed a deck, the later save wins, and a deleted deck stays deleted unless it was saved again later elsewhere.
- **Drill settings sync** when chosen (new cards a day, the review cap, the streak line): the later change wins. Left off, each device keeps its own limits.
- **The streak's day log syncs with progress,** merged as every day either device drilled, so a streak carries across devices.

### Fixed

- Synced progress now carries when each card was first started (and whether it came from Anki), so today's new-card count agrees across devices, as decision 001 intended. Before, a card started on one device could count as reviewed rather than started on the other.

### Notes

- The day log, decks and settings share a new Drive file, `kanji-nexus-drill.json`; the parts a device doesn't sync are left as Drive has them. Decks and settings now record when they last changed (older ones count as changed long ago), and deleted decks are remembered (`kanji_nexus_drill_decks_removed`). The choices are `kanji_nexus_gdrive_sync`.
- Unit tests cover the choices and every merge (`core/drill-sync.js`, 100% of lines), the decks' and settings' change times, and the progress merge keeping the first start.

## [0.8.0] — 2026-12-16 — The daily drill

The milestone of the SRS drill rework ([decision 001](docs/decisions/001-drill-in-daily-shares-with-a-schedule-per-card-and-direction.md)), which names it 0.8.0: daily shares with a schedule per card and direction (0.7.3 and earlier), the drill's home page (0.7.4), decks (0.7.5), component cards (0.7.6), and now feedback about today.

### Added

- **Today's progress in a session:** the session bar shows "8 / 22 today", counting every deck the way the daily limits do. Practice ahead still counts its own cards.
- **End-of-session summary:** cards, how many were right the first time, Agains, new cards, milestones passed and the streak.
- **Milestones:** 10, 25, 50, 100… cards started or mastered, and 3, 7, 14, 30… days in a row. Each pops up as it's reached and is listed in the summary.
- **Day streaks**, shown on the home page by default, with **Show streak** in the settings to hide them. A streak stays alive until the day's cards are done.
- **A backlog after a break is spread over days:** when reviews pile up while you're away, the home page suggests a review cap that clears them in about five days, set with one tap. With a cap, it says how many reviews wait beyond it and how long they take.

### Notes

- Active days are logged on this device (`kanji_nexus_drill_days`) and also read from your progress records, so a streak built on another device that syncs progress mostly carries over.
- Unit tests cover streaks, milestones, the summary and the backlog (`core/progress.js`, 100% of lines).

## [0.7.6] — 2026-12-16 — Component cards

The fourth step of the SRS drill rework for 0.8.0 ([decision 001](docs/decisions/001-drill-in-daily-shares-with-a-schedule-per-card-and-direction.md)).

### Added

- **Component cards:** each radical or component that two or more kanji in the map share (氵, 門, 日…) is now a card of its own, on its own schedule. The front shows the shape; the back gives its name, meaning, radical number and strokes, the kanji in the map that contain it (tap one for its details) and where to look it up. Pick them alone with the new **Components** deck kind; **All** includes them.
- **部首 line on kanji cards:** after the reveal, a kanji card shows its radical, with its name, meaning and where it sits in the kanji.

### Notes

- Component cards are drilled Kanji → Reading only (they have no reading to ask for). In a cluster deck, a component card counts when two or more of its kanji are in the cluster; in a component deck, the component's own card is included.
- Both need the kanji breakdown data (`site/kanji/`); without it the drill works as before, with no component cards and no 部首 line.

## [0.7.5] — 2026-12-16 — Drill decks

The third step of the SRS drill rework for 0.8.0 ([decision 001](docs/decisions/001-drill-in-daily-shares-with-a-schedule-per-card-and-direction.md)).

### Added

- **Decks:** saved filters over your cards, never separate progress. On the drill's home page, pick what to drill and **Save as deck**; tap a deck to drill it again, × to delete it. Switching decks never loses or resets progress, and the daily limits stay the same for the whole drill.
- **New filters:** status (new, due, learning, mastered), a **cluster** (kanji joined by the words they share), and a **component** with its family (the kanji that contain it, such as every kanji with 門, and their words).
- **Several grammar tags at once:** a card with any of the chosen tags is in the deck.

### Notes

- Decks are kept on this device, like the daily settings. A deck saved with "This map" keeps that map when another one is open.
- Unit tests cover which cards a deck takes and the saved decks (`core/decks.js`, 100% of lines).

## [0.7.4] — 2026-12-16 — Drill home page

The second step of the SRS drill rework for 0.8.0 ([decision 001](docs/decisions/001-drill-in-daily-shares-with-a-schedule-per-card-and-direction.md)).

### Added

- **The drill opens on a home page:** today's goal (the reviews and new cards still to do), a **Start** or **Resume** button, today's progress ("8 / 22 today", counting every deck), the deck's filters and the daily settings. **Home** in a session goes back to it and keeps the session.
- **What's ahead:** for the deck you've chosen, the day every card will have been started at your **New / day**, and the reviews expected on each of the next 30 days if they go well, as a chart (hover a bar for its day) or a table.

### Changed

- **New / day** and **Review cap / day** moved from the filters to the home page's settings.
- **Back to drill** on the map goes straight back to the card you left, not the home page.

### Notes

- Unit tests cover today's progress, the forecast's summary and the progress store's reset and change notifications (`core/srs.js` 99% of lines, was 93%).

## [0.7.3] — 2026-12-16 — Anki readings and more tests

### Fixed

- **Anki import: a word field with furigana and a second spelling** (見[み]る、観る) now gets the reading of the first spelling (みる). It used to take the kana of both (みるる).

### Notes

- Unit tests now cover the Anki parser from text exports to the doc, example sentences, the graph's clusters, kanji edits, link types, reading suggestions and the v1 migration: line coverage of the tested modules is 95% (was 67%). The Go tool gains tests for reading, writing, linting and pruning the data (52% of statements, was 23%).

## [0.7.2] — 2026-12-08 — Drill in daily shares

The first step of the SRS drill rework for 0.8.0 ([decision 001](docs/decisions/001-drill-in-daily-shares-with-a-schedule-per-card-and-direction.md)).

### Changed

- **A drill session is today's share, not the whole deck.** It's the reviews that are due (most overdue first), then the day's new cards: 10 a day by default. A map of 650 unseen cards is now a session of 10, not 650. **New / day** and an optional **Review cap / day** are in the drill's options, for the whole drill on this device. Changing them updates the session you're in.
- **The numbers at the top are today's:** reviews still due today and new cards left today, then learning and mastered. "Due Today" used to count every unseen card.
- **When today's share is done,** the drill says how many new cards tomorrow brings and how many reviews the cap held back. **Practice All** is now **Practice ahead**, which goes on past the limits.
- **Reading → Kanji has its own schedule.** Answering one direction no longer moves the other. Your existing progress stays with Kanji → Reading, where it came from.

### Notes

- A drill day starts at 4:00, so a session after midnight counts for the evening before.
- Progress records gain `intro`, the time of a card's first review. The daily counts come from it, so they sync with the progress and two devices can't each start ten new cards. Older records count as started before today. Cards carried over from Anki are marked until their first review here, so an import doesn't count as a day's reviews.
- A drill session saved by an earlier version (the whole deck at once) is replaced by today's share the first time the drill opens.
- The forecast (when every card will have been started, and the reviews ahead) is in place for the drill's home page, which comes next.

## [0.7.1] — 2026-12-08 — Lookup links follow the chosen component

Clean-up after 0.7.0's kanji breakdown and pop-up.

### Changed

- **部首を調べる → 部品を調べる:** the lookup links under the breakdown now follow the component you choose, in the map's inspector and in the kanji pop-up. With nothing chosen, or the radical chosen, they're the radical's, as before. A component that is another radical (語's 口) gets that radical's 漢字辞典オンライン page, Wikipedia articles and Wiktionary entry. A component that is a kanji (語's 五) gets the kanji dictionaries and Wiktionary, and anything else Wiktionary (个 by the shape it stands for, 𠆢).

### Fixed

- **Offline:** a kanji whose details were never loaded now says the breakdown isn't available offline, in the pop-up and the inspector, instead of leaving it out without a word. Stats & Index's 部品 view says so too, instead of showing "Loading…" forever.
- **SRS drill offline:** the drill loads the kanji details of its next 20 cards ahead, so a session that goes offline (a phone on a train) still shows their breakdown in the pop-up.
- **々 and other characters without details** no longer ask for a data file that doesn't exist (a 404 in the console when 人々 came up in the drill, or when 々 was tapped). The build lists its detail files in `meta.json` (`files`), and the app only asks for those.

### Notes

- The breakdown's HTML (`core/breakdown-view.js`) has unit tests now, under a small DOM stub (`tests/dom-stub.mjs`, adapted from concatn8-modules).
- `radicals.json` gives KRADFILE's two stand-ins the shape they mean (`shape`: 个 → 𠆢, 乞 → 𠂉); the build checks it's one character.

## [0.7.0] — 2026-12-08 — Kanji breakdown and kanji pop-up

A milestone release. Opening a kanji now shows what it's made of: its 部首, named the way Japanese dictionaries name it in that kanji, and all its components. Each component links to the other kanji in your map that share it, and the radical links to pages about it. Stats & Index and the SRS drill can now open any kanji's details in a pop-up without leaving the page. (0.6.15 was never released; its changes are part of this version.)

### Added

- **部首 (radical):** the shape it takes in this kanji, its name by shape and position (海 → 氵 さんずい, 語 → 言 ごんべん but 警 → 言 げん, 初 → 刀 かたな but 列 → 刂 りっとう), its number, its English meaning and where it sits (偏, 冠, 繞…). English or Japanese, following the language setting.
- **部品 (components):** every component of the kanji with its name, plus stroke count, grade, frequency rank and English meanings.
- **Component links:** each component shows how many other kanji in this map share it. Tap one, or the radical, to light those kanji up on the map with dotted links and list them. Moving to one of them keeps the component, so you can walk the whole family. Nothing is saved to the map.
- **部首を調べる (look up the radical):** under the dictionary links, links to the radical's page on 漢字辞典オンライン (every kanji filed under it), its Japanese and English Wikipedia articles, and the Wiktionary entry for the shape it takes in this kanji (氵 rather than 水).
- **Kanji pop-up:** on Stats & Index and in the SRS drill, clicking a kanji opens its details (readings, notes, compounds, 部首・部品 and lookup links) in a window over the page, a bottom sheet on phones, so you stay where you were. It's view-only, with **Open in Map** for editing. Kanji from a component's family open in the same window, with Back. In Stats & Index the kanji cards, Top Kanji Hubs, the kanji on word cards and the kanji in つながり open it, and each kanji card's **Map** pill still goes to the map. In the drill the kanji of the word and the Constituent Kanji chips open it **after the reveal only**: it never flips or advances the card, and the keyboard can't rate while it's open.
- **Stats & Index → つながり (Connections):** the Clusters tab becomes つながり, with two views: クラスター (kanji joined by shared compounds, as before) and 部品 (kanji joined by a shared component). 部品 lists every component two or more kanji in the map share, most shared first, and works with the search box and the kana bar.
- Credits for the new data (KANJIDIC2 and KRADFILE, © EDRDG, CC BY-SA 4.0; KanjiVG, © Ulrich Apel, CC BY-SA 3.0) under the version in the Data panel.

### Notes

- The data is built at deploy time, like the dictionary: KANJIDIC2, KRADFILE/RADKFILE and KanjiVG, combined by `kanjinexus kanji build` with Kanji Nexus's own radical name table (214 radicals). The app fetches it as needed, and what you've opened keeps working offline.
- KanjiVG covers about 6,400 of the 10,400 kanji. For the rest, the radical is named on its own (みず rather than さんずい). A few Japanese dictionaries file some kanji under a different radical than KANJIDIC2 does.
- The browser tests take concatn8-modules 0.1.10's copy, which counts WebKit's wording of a failed request as one while offline. Before it, the offline check failed in WebKit and iPhone whenever the drill opened a kanji whose details had never been loaded, which the app handles (the breakdown stays hidden).

## [0.6.14] — 2026-12-01 — Main features tested offline

Nothing changes on screen. The browser tests' offline check now uses its pages once online, then again with the network off, so it checks that the main features work offline and not only that the pages open. Takes concatn8-modules 0.1.9's copy of the tests.

## [0.6.13] — 2026-12-01 — Deploy after a tested release

Nothing changes on screen. 0.6.12 reached master but didn't deploy: when the browser tests were skipped because development had already passed the same code, GitHub skipped the deploy job too. The deploy job now runs whenever the build succeeds. This release deploys 0.6.12's changes.

## [0.6.12] — 2026-12-01 — Browser tests once per change

Nothing changes on screen. The browser tests now run once per change instead of on every pull request and push, which roughly halves their CI minutes: on every push to development, and on master only for code that hasn't already passed them on development, so every release is still tested before it deploys. Pull requests skip them. Takes concatn8-modules 0.1.7's copy of the tests.

## [0.6.11] — 2026-12-01 — Browser tests

Nothing changes on screen. Every push and pull request now checks Kanji Nexus in Chromium, Chrome, Edge, Firefox and WebKit (the engine in Safari), at desktop size and as an Android phone and an iPhone, and a deploy only goes out when they pass. Real Safari runs once a week on macOS.

### Added

- The concatn8 browser tests (concatn8-modules 0.1.6's `browsers` module), copied into
  `tests/c8/browsers/`, with Kanji Nexus's pages and steps in `tests/browsers.json`. They
  cover the index, drill and stats pages: the map opens and a kanji opens in the inspector, a drill card flips and takes a rating, and the stats load, and the language switch. Every page must also open offline after one visit, and the manifest must meet the install rules.
- A `browsers` job in the deploy workflow, which the build needs, and a weekly
  `safari.yml` for real Safari.

### Changed

- `tools/check-copy.sh` refreshed from concatn8-modules 0.1.6: it ignores the browser
  tests' installed `node_modules`. CI checks `tests/c8` too.

## [0.6.10] — 2026-12-01 — Shared Japanese text, Drive sign-in and app shell

Nothing changes on screen, and Google Drive stays connected. The add-word form, the inspector, the Anki import and Clean up this map now use the shared Japanese text module, Google Drive sync uses the shared Drive module, and the header, tab bar, Data panel and offline support use the shared app shell.

### Changed

- `kana.js`, `ime.js` and `dict.js` moved from `site/js/core/` to concatn8-modules 0.1.2's `japanese`
  module, copied into `site/js/c8/japanese/`.
- `site/js/c8/config.js` says where the dictionary shards are (`dict.url`, `site/dict/`)
  and versions them with the build id (`dict.version`).
- Google sign-in, the Drive file calls and the sync decision (`sync/google-drive/auth.js`,
  `drive.js`, `logic.js`) moved to concatn8-modules 0.1.3's `drive` module, in
  `site/js/c8/drive/`. The sync plugin itself (which files, merging, the Data panel) stays
  in `sync/google-drive/index.js`.
- The Google client ID moved from `site/js/sync/config.js` to `site/js/c8/config.js`
  (`drive.clientId`). The sign-in token keeps its key, `kanji_nexus_gdrive_token`.
- The page shell (nav, tab bar, ⋯ sheet, Data panel frame, version footer and update
  notice) moved from `site/js/core/hub.js` to concatn8-modules 0.1.4's `shell` module.
  The pages, version and credits are `shell` in `site/js/c8/config.js`. `hub.js` keeps
  deep links, Back to drill, the map switcher, the Data panel's map, backup and reset
  blocks, the Anki import and the sync plugins.
- `site/sw.js` uses the shared service worker (concatn8-modules 0.1.4's `sw` module, `js/c8/sw/core.js`) and only
  names Kanji Nexus's cache.

## [0.6.9] — 2026-12-01 — Family theme

Kanji Nexus keeps its blue, so it looks almost the same: the page background has a faint blue tint and a thin blue stripe runs under the header. Everything else stays the same, and matches the other concatn8 apps.

### Changed

- The theme now comes from concatn8-modules 0.1.1 (`site/js/c8/theme/`: `tokens.css`,
  `base.css` and the Inter font) instead of the app's own `css/base.css` and `fonts/`.
- `css/brand.css` holds Kanji Nexus's colours in that theme.
- The map switcher and Anki import styles moved from `css/base.css` to `css/app.css`.
- `tools/check-copy.sh` refreshed from concatn8-modules 0.1.1, so stray CSS and font
  files in the copy are caught too.

## [0.6.8] — 2026-12-01 — Shared web core

### Changed

- **Shared code:** language and theme preferences, toasts and dialogs, icons, the install
  prompt and service worker, and small helpers now come from concatn8-modules (web-core
  0.1.0, copied into `site/js/c8/`), the same code Reibun, Avalon and Shaberi use.
  Nothing changes on screen, and your language and theme choices carry over.

### Build

- Deploys are stamped by `bh static stamp` from build-helpers 0.1.2 instead of this
  repository's own `tools/stamp-deploy.sh`, which is gone. The deployed files are the same.

## [0.6.7] — 2026-11-29 — concatn8 app picker

### Added
- **App picker,** the first link from Kanji Nexus to its sister apps.
  Behind the concatn8 badge (C+8) in the header, a menu lists every concatn8 app
  (Avalon, Reibun, Kanji Nexus, Shaberi) with its emblem and a one-line description,
  marks the one you're in, and links to concatn8.com. It stays in the header on phones,
  and works with the keyboard (arrow keys, Escape). The picker is loaded from
  concatn8.com, so changes to it reach all four apps without releasing them; the
  bundled copy (`site/js/core/concatn8-apps.js`) shows at once and covers being
  offline, and the service worker keeps the last hosted copy for installed apps.

## [0.6.6] — 2026-11-28 — New emblem

### Changed
- **New emblem,** part of a shared look across the concatn8 language tools: the map's
  own kanji node (white circle, blue ring, 字 over its reading じ) with a gold anchor on
  the ring. `icon.svg` is the detailed version (app icons); the new `favicon.svg` is a
  simplified cut for the browser tab and the header badge. PNG icons regenerated.

## [0.6.5] — 2026-11-27 — Example sentences & map clean-up

### Added
- **Example sentences on words** (`examples: [{ ja, reading?, en? }]` in `words.json`).
  The inspector lists them with the word highlighted and lets you add, edit and delete
  them; the drill shows up to two on the back of the card.
- **Anki import reads example sentences.** Sentence fields (Kaishi: Sentence / Sentence
  Furigana / Sentence Meaning; Core: Expression / Sentence-Kana / Sentence-English) are
  guessed like the other fields and become each word's example. **Sentence-only notes**
  become examples of the words they contain instead of map nodes; sentences that match
  no word are skipped and counted.
- **Clean up this map** (map menu): checks the open map and lists suggestions with
  checkboxes, applied together as one undoable step:
  - sentences stored as words → examples of the words they contain (node removed)
  - one kanji read in katakana (借 シャク) → that kanji's on'yomi
  - readings that don't fit the spelling → the part that fits, or the dictionary's
  - empty readings, meanings and tags → from the dictionary (pick the entry where
    there are several, e.g. 生 なま / せい)
  - kanji without readings → guessed from their words (opt-in)
- **Fill from dictionary** in the inspector when a word's reading or meaning is empty.

### Fixed
- Edits made just before leaving a page could be lost (the IndexedDB write didn't
  finish in time; about 1 in 6 when switching pages straight after an edit). An unsaved
  map is now also written synchronously on page exit and recovered on the next load.
- Anki import: furigana without a space before it (`は学生[がくせい]`) no longer drops
  the kana in front of the kanji from the reading; a reading column with a few
  sentence readings in it is still recognised.

## [0.6.4] — 2026-11-27 — Drill sessions & progress sync

### Added
- **Drill sessions are saved.** The queue, the current card (flipped or not) and the
  count so far survive leaving the page: “View in map”, switching tabs, reloading or
  the app being closed. The session lasts until it is finished or restarted; changing
  the filters starts a new one. Vocabulary edits update the session instead of
  restarting it (deleted words drop out, new ones join at the end).
- **Back to drill:** a map opened from a drill card shows a “ドリルに戻る · 2 / 45” button
  that returns to the same card. It stays while you explore the map (reloads
  included) and goes away once you open another page.
- **Restart** (next to the session progress) starts the session over without touching
  your review history — unlike **Reset SRS progress**, which erases it.
- **Drill progress syncs with Google Drive** (`kanji-nexus-srs.json`), merged card by
  card: the later review of a card wins, so two devices never conflict. Resetting
  progress carries across devices too, and older reviews can't come back.

### Changed
- Review records now carry the time of the last review (`at`); imported Anki progress
  counts as reviewed at import time.
- **Tidy up keeps the map round and central.** Clusters are packed around the middle,
  biggest first, each at the nearest free spot on an outward spiral, instead of in rows
  (where hundreds of small clusters ended up far from everything). Small clusters sit
  closer together, big ones get more room. On a 2,300-node Anki map the farthest node
  is about half as far from the centre as before.

### Fixed
- Anki import: a reading field that holds more than the reading (a conjugation table,
  several forms, HTML tables) no longer becomes one long run of kana. Readings must fit
  the spelling (each kanji 1–6 kana, written kana as written); the first one that fits
  is used, otherwise the reading is left for the dictionary to fill.
- Anki import: a single kanji with a katakana reading (借 シャク) is treated as that
  kanji's on'yomi, not as a separate one-character word.

## [0.6.3] — 2026-11-27 — Maps & Anki import

### Added
- **Several maps.** Each map is its own graph (words, kanji, links, layout, undo
  history). Switch from the map name next to the logo; **Manage maps** renames,
  duplicates, downloads and deletes them. Each map remembers its own camera.
- **Import Anki decks** (switcher menu, Manage maps, or the Data panel):
  `.apkg` / `.colpkg` from any Anki version (2.0, 2.1, and the newer zstd format),
  and “Notes in Plain Text” / CSV / TSV exports. The importer guesses which field is
  the word, reading and meaning (Kaishi, Core 2k/6k and common layouts work out of
  the box), shows a preview, and handles furigana syntax (`日本[にほん]`), HTML,
  homographs (人 ひと / じん become two words) and kanji decks (on/kun readings).
  Import as a new map (laid out before it opens) or add to the open map (undoable).
  Optionally carries Anki review progress into the drill and fills empty readings and
  meanings from the dictionary. The file is read on the device; nothing is uploaded.
- **Drill scope:** drill this map or all maps. A word that appears in several maps is
  one card (progress is shared by spelling).
- Backups and transfer links carry the map name; loading one asks whether to add it as
  a new map or replace the open one. **Download all maps** saves every map in one file.

### Changed
- Maps are stored in IndexedDB instead of localStorage (room for large decks). Existing
  data moves into a map called “マイマップ” on first load; the old localStorage copy is
  left in place as a backup.
- Google Drive sync now keeps every map: one file per map plus a small index, so only
  changed maps upload. Renames and deletions carry across devices. The single file
  from 0.6.0–0.6.2 is adopted as your migrated map's file, not duplicated. A new
  device's untouched sample map gives way to the maps already in Drive.

### Fixed
- Opening a transfer link no longer holds up the page until its dialog is answered.

## [0.6.2] — 2026-11-24 — Map layout

### Changed
- New layout engine (force-directed, d3-force): links act as springs, nodes repel,
  and collisions use each node's real size, so nothing overlaps or crowds.
- Adding words no longer crams them into the nearest gap. A new word starts between
  its kanji (or on the free, outward side of a single kanji) and its nearest
  neighbours shift aside to make room, with a short animation; the rest of the map
  stays put. Back-to-back adds around one kanji spread evenly around it.
- **Tidy up** (replaces 自動整列): each connected cluster gets an organic layout with
  its busiest kanji in the middle, untangled to minimise crossing lines, and the
  clusters are packed into rows with even gaps — compact, not spread out. Large maps
  (400+ nodes) lay out in a background thread so the page never freezes. Undoable.
- The inspector's "Center between parents" is now **Tidy around this**.
- The starter sample was re-laid-out with Tidy up.

### Added
- **Pins**: dragging a node pins it (small pin badge), and automatic layout never moves
  pinned nodes. Pin/unpin from the right-click / long-press menu; "Unpin all" in the
  View menu. "Add here" pins the new node where you clicked. In `layout.json` a pinned
  position is `[x, y, 1]`.

## [0.6.1] — 2026-11-24 — Polish

### Changed
- New Japanese name: **漢字ネクサス** (was 漢字ネットワーク), shown in every page header,
  the window title and the installed app.
- New app icon: a kanji practice grid (田字格) at the hub of a colourful node network,
  drawn as pure shapes so it renders the same everywhere, from the browser tab to the
  home screen.
- One font system: Latin letters and numbers come from a bundled Inter (identical on
  every device), Japanese from the platform's best Japanese font; all buttons and
  chips inherit it, and numbers use equal-width digits.
- One icon set (Lucide) replaces emoji and text symbols throughout.
- Desktop header streamlined: a prominent search field (/), one **Add** button
  (word or kanji, also N / K), undo/redo, and a single **View** menu for display
  toggles, link mode, fit and auto-arrange.
- Tablets (iPad etc.) get the desktop layout with touch-sized controls and the
  read-first inspector; the phone layout now starts below 700px wide.

### Added
- Context menu on the map: right-click, or long-press on touch, a node (open, edit,
  link from here, center, delete) or empty space (add word/kanji here, fit,
  auto-arrange).
- Back-to-back entry: Enter saves the word or kanji and clears the form for the next
  one (waiting a moment for the dictionary if needed); a running list shows what you
  added; Done / Esc closes and shows the last one.
- Reading fields format as you type: hiragana for readings and kun'yomi, katakana for
  on'yomi; romaji converts live without an IME (kouzou → こうぞう); a double space
  inserts ・ between readings.

## [0.6.0] — 2026-11-24 — Dictionary

### Added
- Built-in dictionary (JMdict, English): typing a new word fills in its **meaning**,
  **reading** and matching **grammar tags** (suru-verb, transitive/intransitive,
  na-/i-adjective, adverb, usually kana). Fields you edit yourself are never
  overwritten; words with several entries (生物: せいぶつ / なまもの) offer chips to
  switch, and the IME reading picks the right one automatically.
- Words have a new optional `meaning` field, shown in the inspector, stats index and
  drill (on the answer side, and as a hint when drilling Reading → Kanji), and
  searchable (e.g. "structure" finds 構造).
- The starter sample now has meanings.
- `kanjinexus dict build` (deploy) and `kanjinexus dict fill` (fill missing meanings
  in `site/data`).

Dictionary data: JMdict © EDRDG, CC BY-SA 4.0.

## [0.5.0] — 2026-11-24

### Added
- App version and build id in the 💾 Data panel and the ⋯ sheet, plus an
  `app-version` meta tag on every page (`curl -s <site> | grep app-version`).
- An "Updated to vX.Y.Z" notice with a link to this changelog the first time a
  device opens a new version.

### Fixed
- Updates no longer arrive half-applied (new HTML with old CSS/JS from the
  Cloudflare or browser cache). Every deploy now references its CSS/JS with
  `?v=<build>` URLs, and pages always revalidate with the server.

## [0.4.0] — 2026-11-24 — Mobile & installable app (#3)

### Added
- Phone layout: bottom tab bar, ⋯ sheet, bottom-sheet forms that stay above the
  keyboard, map search with results, tools sheet, ＋ button, read-first inspector
  sheet with swipe gestures, Undo snackbar, readable start / remembered map position.
- Reading filled in automatically from IME input (こうぞう → 構造).
- Drill: compact stats, folded filters, answer buttons fixed in the thumb zone.
- Installable PWA with offline support (manifest, icons, service worker).

### Fixed
- On phones the map toolbar was unreachable, page tabs overflowed, drill rating
  buttons were off-screen, and iOS zoomed into every text field.

## [0.3.0] — 2026-11-24 — Google Drive sync (#2)

### Added
- Optional sync of your data through a hidden app folder in your own Google Drive,
  with automatic sync, content-based conflict handling, and a status badge.

## [0.2.0] — 2026-11-24 — Core rework (#1)

### Changed
- Hand-editable data model (`site/data/*.json`), shared core modules, one module per
  page, shared stylesheet; old data and drill progress migrate automatically.
- Pages renamed: `kanji_stats.html` → `stats.html`, `kanji_drill.html` → `drill.html`.

### Added
- 💾 Data panel (backup files, transfer links, reset/erase), starter sample covering
  every feature, `kanjinexus` Go tool, CI lint before deploy.

## [0.1.0] — 2026-11-21

- Initial prototype: kanji map, stats & index, SRS drill.
