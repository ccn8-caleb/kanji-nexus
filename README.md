<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/readme/lockup-dark.svg">
    <img src="docs/readme/lockup-light.svg" alt="Kanji Nexus 漢字ネクサス" width="440">
  </picture>
</p>

<p align="center">
  Map, explore and drill Japanese kanji and the words built from them.<br>
  In your browser, offline, with no account.
</p>

<p align="center">
  <a href="CHANGELOG.md"><img alt="Version 0.8.4" src="https://img.shields.io/badge/version-0.8.4-2563eb"></a>
  <a href="https://github.com/ccn8-caleb/kanji-nexus/actions/workflows/static.yml"><img alt="CI" src="https://github.com/ccn8-caleb/kanji-nexus/actions/workflows/static.yml/badge.svg?branch=master"></a>
  <a href="#tests-and-coverage"><img alt="Coverage 97%" src="https://img.shields.io/badge/coverage-97%25-10b981"></a>
  <a href="#browsers-and-pwa"><img alt="PWA: installable, offline" src="https://img.shields.io/badge/PWA-installable%20%C2%B7%20offline-10b981"></a>
  <a href="LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-64748b"></a>
</p>

<p align="center">
  <b><a href="https://kanjinexus.concatn8.com">Open Kanji Nexus</a></b> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="https://github.com/ccn8-caleb/kanji-nexus/issues">Report a problem</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/readme/map-dark.webp">
    <img src="docs/readme/map-light.webp" alt="The map: the kanji 変 opened, with its five compounds around it and the inspector on the right" width="860">
  </picture>
</p>

## At a glance

| | |
| --- | --- |
| **Version** | 0.8.4 (alpha). The live app at [kanjinexus.concatn8.com](https://kanjinexus.concatn8.com) updates when a release reaches `master`. |
| **Tests** | 118 unit tests, plus Go tests for the build tool (53% of its statements). Coverage of the 15 app modules they load: **99% of lines**, 90% of branches, 98% of functions. The pages are exercised by the browser tests. [Details](#tests-and-coverage) |
| **Browsers** | Tested automatically in Chrome, Edge, Chromium, Firefox and WebKit, at desktop and phone sizes. Real Safari and real phones not checked yet. [Details](#browsers-and-pwa) |
| **PWA** | Installable, and every page works offline after one visit |
| **Your data** | Stays in your browser. Optional sync to a hidden folder in your own Google Drive |

## Contents

- [Using Kanji Nexus](#using-kanji-nexus)
  - [Screenshots](#screenshots) · [Getting started](#getting-started) · [Maps and Anki import](#maps-and-anki-import) · [Drill sessions](#drill-sessions) · [Dictionary](#dictionary) · [Kanji breakdown](#kanji-breakdown-部首部品) · [On desktop and tablet](#on-desktop-and-tablet) · [On phones](#on-phones) · [Your data](#your-data)
- [Browsers and PWA](#browsers-and-pwa)
- [Developing](#developing)
  - [Running it locally](#running-it-locally) · [Tests and coverage](#tests-and-coverage) · [Data format](#data-format) · [Maintenance tool](#maintenance-tool-go) · [Code layout](#code-layout) · [Versions and releases](#versions-and-releases)
- [Credits and licence](#credits-and-licence)

---

## Using Kanji Nexus

Kanji Nexus turns your vocabulary notebook into a connected map. Each kanji is a node, and every word you add hangs off the kanji in its spelling, so you see which words share a character and how they relate. Three pages share the same data:

| Page | What it's for |
| :--- | :--- |
| **Map** | Add kanji and words, link related words (synonyms, antonyms, lookalikes…), and arrange them on a canvas. Undo and redo cover everything. |
| **Stats & Index** | Your most connected kanji, tag and link counts, and an あ〜わ index of everything. A kanji opens its details in a pop-up; words and the Map buttons jump to the map. |
| **SRS Drill** | Spaced-repetition flashcards (SM-2) in daily shares: the reviews due today and a set number of new cards a day, with today's progress, a session summary and day streaks. Kanji → Reading or Reading → Kanji (each on its own schedule), with cards for shared components too, and saved decks. |

### Screenshots

| Stats & Index | SRS Drill |
| :---: | :---: |
| <img src="docs/readme/stats.webp" alt="Stats & Index: totals, top kanji hubs and tag counts" width="420"> | <img src="docs/readme/drill.webp" alt="SRS Drill: the card 対照 waiting to be revealed" width="420"> |

| Map on a phone | Drill on a phone, dark theme |
| :---: | :---: |
| <img src="docs/readme/phone-map.webp" alt="The map on a phone, with the bottom tab bar" width="220"> | <img src="docs/readme/phone-drill.webp" alt="The drill on a phone in the dark theme" width="220"> |

### Getting started

1. **Open [kanjinexus.concatn8.com](https://kanjinexus.concatn8.com).** The first visit opens a small sample map, so you can try everything before adding your own words.
2. **Add a word** with **＋ Add** (or `N`). Type the reading in kana and convert it as usual: the meaning, reading and grammar tags fill in from the built-in dictionary.
3. **Bring your Anki decks** from the map menu next to the logo → **Import Anki deck**. The file is read on your device and never uploaded.
4. **Drill** on the SRS Drill page: each day brings the reviews that are due and 10 new cards (you can change both). Progress is saved after every card.
5. **Install it** (optional): ⋯ → **Install app** on Android, Chrome and Edge, or Share → **Add to Home Screen** on iPhone and iPad.

### Maps and Anki import

* **Several maps.** Each map is a separate graph with its own layout and undo history: one for a textbook, one for a JLPT level, one imported from Anki. Switch from the map name next to the logo; **Manage maps…** renames, duplicates, downloads and deletes them.
* **Import Anki decks** from the same menu: `.apkg` / `.colpkg` (Anki 2.0, 2.1 and the newer zstd format) or a “Notes in Plain Text” / CSV / TSV export. The importer guesses the word, reading and meaning fields (you can change them), previews the result, understands furigana syntax (`日本[にほん]`) and kanji decks (on/kun), and can bring your Anki review progress into the drill. Import into a new map or add to the open one. The file is read on your device and never uploaded. The SQLite reader ([sql.js](https://github.com/sql-js/sql.js), MIT) and Zstandard decoder ([fzstd](https://github.com/101arrowz/fzstd), MIT) are vendored in `site/js/import/vendor/` and load only when you import.
* **Example sentences** come along too: each word gets the example from its note (Kaishi, Core and similar decks are recognised), and notes that are only a sentence become examples of the words they contain rather than map nodes.
* **New kanji get every reading KANJIDIC2 lists.** A kanji that arrives with no readings (added by hand, created with a word, imported from Anki, made by the clean-up) is filled with all of KANJIDIC2's on and kun readings from the kanji breakdown data, as part of the same edit: one Undo takes both back. Readings you or your deck gave are never replaced. Adding never waits for the data: without it (not installed, or offline before it was loaded) the kanji stays empty for the clean-up. In the map's kanji panel, KANJIDIC2 readings a kanji doesn't have yet show as chips to add.
* **Clean up this map** (map menu) checks a map and suggests fixes you can tick and apply in one undoable step: sentences stored as words, one-kanji words read in katakana, readings that don't fit the spelling, empty readings/meanings filled from the dictionary, and readings for kanji that have none. Those readings come only from KANJIDIC2 (every one it lists); a kanji made from a one-kanji word gets them too. When the dictionary or the kanji data isn't installed, or can't be reached offline, the dialog says what it couldn't check.
* **Drill progress is shared by spelling**, so a word in several maps is one card. The drill can run on this map or on all maps.

### Drill sessions

* **The drill opens on its home page:** today's goal (the reviews and new cards still to do) and **Start** or **Resume** come first, with today's progress ("8 / 22 today", counting every deck) and the deck's numbers on one line under them. Then the deck as one line ("This map · All · Kanji → Reading") with **Change**, and **What's ahead** and **Settings**, folded until you open them (each shows a one-line summary). What's ahead is a forecast for the deck at your **New / day**: the day every card will have been started, and the reviews expected on each of the next 30 days if they go well (as a chart, or a table under it). **Home** in a session goes back to it; the session is kept.
* **Decks are saved filters,** never separate progress. **Change** next to the deck opens every filter in one panel (a bottom sheet on phones); pick the cards to drill: this map, all maps or a deck's own map; kind; direction; status (new, due, learning, mastered, in that direction); a **cluster** (kanji joined by the words they share); a **component** and its family (its own card, the kanji that contain it and their words; needs the kanji breakdown data); and grammar tags (any of those chosen). **Save as deck** names the filters; tap a deck to drill it again, or × to delete it. Progress stays per card, so switching decks never loses or resets anything. Decks are kept on this device, and can sync through Google Drive if you choose. A deck saved with "This map" keeps that map, even when another map is open.
* **Feedback about today:** in a session the bar shows today's progress ("8 / 22 today", every deck, as the daily limits count it). When a session is done, its summary gives the cards, how many were right the first time, the Agains, the new cards, any milestones passed (cards started, cards mastered, days in a row; each also pops up as it's reached) and the streak.
* **Day streaks:** the home page shows how many days in a row you've drilled, and that today's cards keep it going. **Show streak** in the settings hides it (and its milestones). The days are logged on this device and also read from your progress; with Google Drive sync, the day log syncs along with the progress, so a streak carries across devices.
* **A backlog after a break** is spread over days: when reviews pile up while you're away (50 or more after two days or more) the home page suggests a review cap that clears them in about five days, set with one tap. With a cap, it says how many reviews wait beyond it and how long they take at the cap.
* **Component cards:** each component two or more kanji in the drill's maps share (氵, 門, 日…) is a card of its own (`c:氵`), on its own schedule. The front is the shape; the back its name, meaning, radical number and strokes, the kanji containing it (each opens the kanji pop-up) and where to look it up. They're drilled Kanji → Reading only, and come with **All** or alone as the **Components** deck kind. Kanji cards show the kanji's **部首** under **Details** after the reveal. Both need the kanji breakdown data; without it the drill has neither.
* **A session is today's share** of the cards the filters pick: the reviews that are due (most overdue first), then the day's new cards. **New / day** (default 10) and **Review cap / day** (default none) are in the home page's settings and apply to the whole drill on this device (or on every device, if you sync settings), whatever you filter, so switching decks can't start extra new cards. Changing them updates the session in place. A drill day starts at 4:00, so a session after midnight counts for the evening before. When today's share is done, the drill says what tomorrow brings; **Practice ahead** (in the deck's **Change** panel) goes on past the limits, with cards not due yet and new ones.
* **Each direction has its own schedule:** answering Kanji → Reading doesn't move the Reading → Kanji card, and the other way round. Progress from before 0.8.0 is Kanji → Reading's.
* How the drill is designed, and why: [decision 001](docs/decisions/001-drill-in-daily-shares-with-a-schedule-per-card-and-direction.md).
* A drill session (queue, current card, count) is saved after every step and lasts until you finish it or press **Restart**. Leaving the page, reloading or closing the app doesn't lose it; changing the filters starts a new session.
* **After the reveal the card shows only the answer:** the kanji or word, its reading and meaning, its tags and the rating buttons. Everything else (the 部首 line, notes, examples, Connected Compounds, Constituent Kanji, the dictionary links and **View in Map**) is under **Details**, a window over the card (a bottom sheet on phones). Opening it never flips or rates the card, and the rating keys (Space or Enter to reveal, 1 to 4 to rate) wait until it's closed. **D** opens and closes it; Escape closes it too.
* **View in map** under a card's Details opens the map with a **Back to drill** button that returns to the same card (straight to the session, not the home page).
* **Restart** starts the session over; **Reset SRS progress** (header) erases your review history.

### Dictionary

Typing a new word in the add form looks it up in a built-in **JMdict** dictionary (English edition, about 219k entries) and fills in the **meaning**, the **reading** and matching **grammar tags**. Tags come from the part of speech: suru-verb, transitive/intransitive, na-/i-adjective, adverb, usually kana.

* **Your edits win.** A field you've edited yourself is never overwritten.
* **Homographs** (生物: せいぶつ / なまもの) show chips to switch between entries. When the IME reading matches one, that entry is picked automatically.
* **Where it shows:** the meaning is stored in the word's `meaning` field and shown in the inspector, stats index and drill. On the Reading → Kanji side of the drill it's a hint for telling homophones apart. Search covers meanings ("structure" finds 構造).
* **No server involved.** At deploy time CI downloads the latest [jmdict-simplified](https://github.com/scriptin/jmdict-simplified) release and `kanjinexus dict build` splits it into one small file per first character under `site/dict/` (built only, not committed). The app fetches just the file it needs; files you've used keep working offline.
* **Local development:** without `site/dict/` the lookup simply stays quiet. To try it locally, download a `jmdict-eng-*.json.tgz` release, extract it, and run `go run ./tools/kanjinexus dict build <jmdict-eng.json> site/dict`.

### Kanji breakdown (部首・部品)

Opening a kanji shows what it's made of, in Japanese or English:

* **部首 (radical):** the dictionary radical, named the way Japanese dictionaries name it in *this* kanji. The name follows its shape and position: 海 → 氵 さんずい, 語 → 言 ごんべん, but 警 → 言 げん; 初's 刀 is かたな, 列's 刂 is りっとう. It also shows the radical's number (1–214), its English meaning and where it sits (偏 left, 冠 top, 繞 wrap…).
* **部品 (components):** every component of the kanji (語 → 口 五 言), with its name, and stroke count, grade, frequency and English meanings.
* **Component links:** each component shows how many other kanji in this map share it. Tap one (or the radical) to light those kanji up on the map with dotted purple links from the selected kanji, and list them. Moving to one of them keeps the component chosen, so you can walk the whole 氵 family; choosing a kanji without it clears it. Nothing is stored in the map.
* **部首を調べる / 部品を調べる (look up the radical or a component):** below the dictionary links, the same kind of links for the radical: its 漢字辞典オンライン page (every kanji filed under it), its Japanese and English Wikipedia articles (水部, Radical 85) and the Wiktionary entry for its shape in this kanji (氵). Choosing a component switches them to that component: another radical (語's 口) gets the same set for that radical, a component that is a kanji (語's 五) gets the kanji dictionaries and Wiktionary, and anything else Wiktionary (个 by the shape it stands for, 𠆢). Choosing nothing, or the radical, shows the radical's. The 漢字辞典オンライン page ids are in `radicals.json` (`jitenon`); the other links follow from the radical.
* **Kanji pop-up:** on Stats & Index and in the SRS drill, clicking a kanji opens its details in a window over the page (a bottom sheet on phones), so you don't lose your place: the readings and notes saved in the map, its compounds, this breakdown and the dictionary and radical links. It's view-only; **Open in Map** goes to the map to edit. A kanji from a component's family replaces it (with Back), and a compound opens the map at that word. In Stats & Index that's any kanji card, Top Kanji Hubs row, kanji chip on a word card, or kanji in つながり; each kanji card's **Map** pill still goes straight to the map. In the drill it's the kanji of the word, and under **Details** the Constituent Kanji chips and a component card's kanji (Details closes first), **only after the reveal**: opening one never flips or advances the card, and while it's open the keyboard can't rate it, so only a rating moves the drill on. Offline, the breakdown shows for kanji whose details were loaded before (the drill loads those of its next 20 cards ahead); for the rest it says it isn't available offline.
* **Stats & Index → つながり (Connections) → 部品** lists every component that two or more kanji in the open map share, most shared first (single strokes like 一 and 丨 are left out). Search finds a component by its shape (氵), name (さんずい), meaning (water) or one of its kanji, and the kana bar filters by its name. The same tab's クラスター view is the former Clusters tab.
* **Where the data comes from:** at deploy time `kanjinexus kanji build` combines KANJIDIC2 (radical, strokes, grade, frequency, meanings, on and kun readings), KRADFILE/RADKFILE (components) and KanjiVG (which element is the radical, its shape and position) into small files under `site/kanji/` (built only, not committed). The readings add about 60% to the detail files (one file per block of 256 code points, about 24 KB at most, 6 KB compressed), and the app only fetches the files of the kanji it shows. The names are Kanji Nexus's own table, `tools/kanjinexus/radicals.json`: 214 radicals with Japanese names, English meanings, the names of their variant shapes (氵 さんずい) and of their usual shape by position (言 on the left: ごんべん), plus names for two KRADFILE stand-ins that are shown as they are (个 for ひとやね, 乞 for the top of 毎 and 気), because the exact shapes are rare characters many fonts lack; their `shape` (𠆢, 𠂉) is what the lookup links use. The build checks it and copies it to `site/kanji/radicals.json`.
* **Limits:** the radical follows KANJIDIC2's classical (Kangxi) radical, which a few Japanese dictionaries file differently. Shape and position come from KanjiVG, which covers about 6,400 of the 10,400 kanji; the rest are named by the radical alone. Components are KRADFILE's flat list, not a tree: 語 has 五 and 口, not 吾.
* **Local development:** without `site/kanji/` the section doesn't appear (and the browser console shows the missing files). Run `tools/kanji-data.sh` to build it: it downloads the latest [jmdict-simplified](https://github.com/scriptin/jmdict-simplified/releases) and [KanjiVG](https://github.com/KanjiVG/kanjivg/releases) releases with `gh` and runs `kanjinexus kanji build`. CI uses the same script for the deploy and the browser tests.

### On desktop and tablet

* **Header:** search (`/`), one **Add** button for words or kanji (also `N` / `K`), undo/redo, and a **View** menu for display toggles, link mode, fit and auto-arrange. Data, language and theme sit at the right, or under ⋯ on narrower screens.
* **Context menu:** right-click (or long-press on touch) a node to open, edit, link from it, pin/unpin, center it or delete it, or empty space to add a word or kanji right there.
* **Layout:** new words are placed between their kanji and nearby nodes shift aside to make room. **Tidy up** (View menu) re-lays every cluster organically and packs the clusters around the centre, biggest in the middle and small ones filling in around it; pinned nodes (anything you've dragged) never move. The engine is [d3-force](https://d3js.org/d3-force) (ISC), bundled as `site/js/vendor/d3-force.js`.
* **Tablets** (wider than 700px with a touch screen) keep this layout but with touch-sized controls and the read-first inspector.

### On phones

* **Navigation:** a bottom tab bar (Map / Stats / Drill / ⋯). The ⋯ sheet holds Data & sync, language, theme, and **Install app** when the browser offers it.
* **Map:**
  * opens where you left off; on a first visit it opens on the biggest cluster at a zoom where nodes are easy to tap
  * 🔍 opens search with a tappable results list
  * ⚙︎ holds the view toggles, link mode, auto-arrange and redo
  * ＋ adds a word or a kanji
* **Inspector:** tapping a node opens a bottom sheet with a read-first summary, and the map re-centers the node above it. **Edit** (or swiping up) opens the full form; swiping down goes back or closes. Deleting shows an **Undo** snackbar.
* **Adding words:** the form is a bottom sheet that stays above the keyboard, and the keyboard's Next/Done keys move through the fields. The **reading fills itself in** from the kana you typed before converting (こうぞう → 構造 gives こうぞう). This is best effort: it stops as soon as you edit the word by hand, and you can always change it.
* **Drill:** the card fills the screen, rating buttons stay fixed above the tab bar, and Details opens as a bottom sheet. On the home page the deck is one line, and **Change** opens its filters as a bottom sheet.

### Your data

* **First visit:** the app loads the **starter sample** from `site/data/`. The sample shows every link type, grammar tag, and layout tier.
* **Editing:** every change is saved in that browser right away (IndexedDB; one record per map). Undo/redo covers adding, deleting, renaming, linking, dragging, wiping, resetting and imports, per map.
* **The 💾 Data button** is in every page header:
  * **Download / load `.json`:** backups of this map or of all maps. Loading a single-map file asks whether to add it as a new map or replace the open one. Old exports in the `primaryNodes` format are migrated automatically.
  * **Import Anki deck** (see above).
  * **Sync with Google Drive** (when configured, see below): keeps your data in a hidden app folder in your own Google Drive and syncs automatically between devices. Under it, choose what syncs besides the maps.
  * **Transfer link:** the open map is gzipped into a URL `#fragment`. Open the link on another device to import it. The fragment is never sent to any server.
  * **Share file:** sends a backup to the phone's share sheet (AirDrop, Files, Drive, …) where the browser supports it.
  * **Reset to sample** or **Erase this map**. Both can be undone in the current tab.
  * **Edit raw JSON** directly.

Data from earlier versions moves into a map called **マイマップ** on first load: 0.6.x data from `localStorage` (`kanji_nexus_data_v2`), and older `kanji_nexus_data_v1` data, whose SRS progress is carried over to the new node IDs. The old keys are left in place as a backup.

#### Google Drive sync

* **Connecting:** one click, then Google's sign-in popup (consent the first time only). Every map goes into Drive's hidden *app data* folder as its own file (`kanji-nexus-map-<id>.json`), listed in `kanji-nexus-index.json`; only changed maps upload. New maps, renames and deletions carry across devices. A new device's untouched sample map isn't uploaded; it makes way for the maps already in Drive. (The single `kanji-nexus.json` from 0.6.0–0.6.2 is adopted as the file of your migrated map.) It is invisible in the Drive UI, other apps can't read it, and the app can't see any of your other files (scope `drive.appdata`).
* **While connected:** edits sync a few seconds after you make them, and changes from other devices are picked up when you come back to the tab.
* **Sign-in expiry:** Google sign-ins expire after about an hour and can't renew without a click. The 💾 button then shows **☁!** and **Sync now** signs in again.
* **Conflicts are decided by content, per map.** If only one side changed, it wins automatically. If both changed, or a new device's data differs from Drive's, you choose which copy to keep. Taking Drive's copy can be undone with Ctrl+Z on the map.
* **What syncs** is chosen on each device, under the sync buttons in the 💾 panel. Maps always sync. The rest merges without ever asking which copy to keep, and turning a part off stops syncing it but deletes nothing, on the device or in Drive:
  * **Drill progress and streak days** (on by default): `kanji-nexus-srs.json`, merged card by card (the later review of each card wins, keeping when the card was first started), and the streak's day log in `kanji-nexus-drill.json`, merged as every day either device drilled. A progress reset carries across devices.
  * **Saved decks** (off by default): in `kanji-nexus-drill.json`, merged by deck; when both devices changed a deck, the later save wins. A deleted deck stays deleted unless it was saved again later on another device. Two decks with the same name both stay.
  * **Drill settings** (off by default): new cards a day, the review cap and the streak line, as one record; the later change wins. Off, each device keeps its own limits, say a lighter cap on the phone. On, every device uses the same limits. Either way today's new cards are counted from the synced progress, so two devices can't each start a full day's new cards (decision 001 kept settings per device for that reason; the count made it safe to sync them).

**One-time setup (site owner).** Google Drive sync stays hidden until a client ID is configured.

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project and enable the **Google Drive API**.
2. Configure the OAuth consent screen: set the app name and support email, add the scope `https://www.googleapis.com/auth/drive.appdata`, and publish the app. While it is in *Testing*, only listed test users can sign in. `drive.appdata` is a non-sensitive scope, so only Google's basic app verification applies.
3. Create an **OAuth client ID** of type *Web application*. Under **Authorized JavaScript origins**, list every origin you serve from, e.g. `https://kanjinexus.concatn8.com` and `http://localhost:8000`.
4. Put the client ID in `site/js/c8/config.js` (`drive.clientId`) and deploy. Client IDs are public by design.

Google sign-in only works on HTTPS (or `localhost`). On a plain-`http://` page the panel offers to reopen the site over HTTPS, and you should enable **Enforce HTTPS** in the repo's Pages settings.

---

## Browsers and PWA

Kanji Nexus is a static site with no build step, written for current browsers. Every change runs the browser tests (`tests/browsers.json`) once on its way through development in Chrome, Edge, Chromium, Firefox and WebKit, at desktop size and as an Android phone and an iPhone, and a deploy only goes out when they pass. Real Safari runs weekly. ✅ means checked on the date shown; ❔ means not checked yet, not that it fails. Real phones are checked by hand (the "Testing in browsers" guide in concatn8-modules).

| Browser | Opens and works | Install | Works offline | Last checked |
| --- | :---: | :---: | :---: | --- |
| Chrome / Edge, desktop | ✅ | ✅ | ✅ | 2026-12-01, automated (Chrome, Edge and Chromium) |
| Firefox, desktop | ✅ | not offered by Firefox | ✅ | 2026-12-01, automated |
| Safari, macOS | ✅ | ❔ | ✅ | 2026-12-01, automated in WebKit, Safari's engine. Real Safari: ❔ until the weekly run |
| Chrome, Android | ✅ | ✅ | ✅ | 2026-12-01, automated on an emulated Pixel 7. A real phone: ❔ |
| Safari, iPhone and iPad | ✅ | ❔ (Add to Home Screen) | ✅ | 2026-12-01, automated on an emulated iPhone 14 (WebKit). A real phone: ❔ |

**PWA status**

| | |
| --- | --- |
| **Manifest** | `site/manifest.webmanifest`: standalone display, 192 and 512 px icons plus a maskable one |
| **Offline** | The service worker (`site/sw.js`, the shared concatn8 one in `js/c8/sw/core.js`) is network-first: online you always get the latest deploy, offline every page keeps working. Each deploy stamps it with the commit and the full file list, so one visit caches the whole app and old caches are cleared on update |
| **Install prompt** | ⋯ → **Install app** when the browser offers it (Chrome, Edge, Android). iOS: Share → **Add to Home Screen** |
| **Updates** | The first launch of a new version shows "Updated to vX.Y.Z" with a link to the changelog |
| **Sync after offline** | Google Drive sync resumes when you're back online |

---

## Developing

Plain HTML, CSS and ES modules in `site/`, with no build step and no dependencies at run time. The Go tool in `tools/kanjinexus` checks and formats the sample data. The theme and shared helpers in `site/js/c8/` are a copied [concatn8-modules](https://github.com/ccn8-caleb/concatn8-modules) release: change them there, never here.

### Running it locally

Pages use ES modules and load the starter sample with `fetch`, so they must be served over HTTP. Opening them from `file://` does not work.

```bash
docker compose up -d                 # nginx on http://localhost:8888
# or
python3 -m http.server -d site 8000
```

### Tests and coverage

```bash
node --test tests/*.test.mjs                                   # what CI runs
go test ./...                                                  # the Go tool (CI runs it with gofmt and go vet)
node --test --experimental-test-coverage \
  --test-coverage-exclude='tests/**' --test-coverage-exclude='site/js/c8/**' tests/*.test.mjs
```

The tests cover the pure modules (`schema` with the v1 migration, `graph` with clusters, `ops`, `srs` with the daily plan, today's progress, the forecast and change notifications, `decks`, `progress` (streaks, milestones, the session summary and the backlog), `drill-sync` (what Drive sync carries and its merges), `examples`, `kanji-info`, `anki-parse` from text exports to the doc, the map clean-up's `scan` (its suggestions, KANJIDIC2's kanji readings, what it couldn't check, and its fixes), `kanji-fill` (KANJIDIC2 readings for new kanji, and the watcher that adds them to the edit), `version`), the breakdown's HTML (`breakdown-view`) and progress storage, with a small DOM stub (`tests/dom-stub.mjs`), and check that `site/data` is in canonical form. Coverage on 2026-12-16 (0.8.4):

| Module | Lines | Branches | Functions |
| --- | ---: | ---: | ---: |
| `core/schema.js` | 100% | 91% | 100% |
| `core/constants.js` | 93% | 75% | 100% |
| `core/graph.js` | 100% | 98% | 100% |
| `core/ops.js` | 100% | 96% | 100% |
| `core/kanji-info.js` | 96% | 94% | 90% |
| `core/kanji-fill.js` | 100% | 96% | 100% |
| `core/breakdown-view.js` | 92% | 79% | 90% |
| `core/srs.js` | 100% | 84% | 97% |
| `core/decks.js` | 100% | 96% | 100% |
| `core/progress.js` | 100% | 99% | 100% |
| `core/drill-sync.js` | 100% | 95% | 100% |
| `core/version.js` | 100% | 50% | 100% |
| `core/examples.js` | 100% | 99% | 100% |
| `import/anki-parse.js` | 99% | 85% | 100% |
| `cleanup/scan.js` | 100% | 82% | 93% |
| **All 15** | **99%** | **90%** | **98%** |

The pages, the store, sync and the map canvas (24 more modules) aren't unit-tested. The shared modules in `site/js/c8/` are tested in concatn8-modules. Add a test with every change to the modules above.

### Data format

The starter sample lives in four files in `site/data/`. Backups and transfer links use the same shape, bundled into one object with `"schema": 2` (plus the map's `"name"`). **Download all maps** wraps them as `{ "kind": "kanji-nexus-workspace", "version": 1, "maps": [ { "name", …bundle } ] }`. Each file has **one record per line**, sorted, so pruning by hand is a matter of deleting lines.

```jsonc
// kanji.json — keyed by character
{ "構": {"on":["コウ"],"kun":["かま.える","かま.う"]} }

// words.json — keyed by written form, sorted by reading
{ "構造": {"reading":"こうぞう","meaning":"structure; construction; …","notes":"物事の組み立て・仕組み",
           "examples":[{"ja":"建物の構造を調べる。","reading":"たてもののこうぞうをしらべる。","en":"Examine the building's structure."}]},
  "構成": {"reading":"こうせい","tags":["suru"]} }

// links.json — undirected [word, word, type]
[ ["構成","構造","synonym"] ]

// layout.json — map positions only
{ "kanji": { "構": [80,-620] }, "words": { "構造": [80,-740] } }
```

* **Parent kanji are never stored.** A word attaches to every registered kanji in its spelling, with `々` resolving to the preceding kanji (人々 → 人). Delete a kanji and its words stay; add one and matching words attach to it.
* **Optional fields** (`meaning`, `notes`, `tags`, `examples`, `color`) are omitted when empty or default. An example needs `ja`; `reading` (kana) and `en` are optional.
* **Homographs** use a `#` suffix on the key: `"生物#なまもの"` displays as 生物.
* **Layout is disposable.** Entries missing from `layout.json` are placed automatically next to their kanji. Delete the file's contents (`{"kanji":{},"words":{}}`) and the map tidies itself. A position with a third value, `[x, y, 1]`, is **pinned**: automatic layout never moves it (dragging a node in the app pins it).
* Tags: `suru`, `intransitive`, `transitive`, `na-adj`, `i-adj`, `adverb`, `kana`. Link types: `related`, `antonym`, `synonym`, `derivative`, `lookalike`. Both lists are defined in `site/js/core/constants.js`.

### Maintenance tool (Go)

```bash
go run ./tools/kanjinexus lint                    # unknown tags/types, dangling links, missing kanji, readings, formatting
go run ./tools/kanjinexus fmt [-check]            # rewrite site/data in canonical order and layout
go run ./tools/kanjinexus prune                   # drop dangling links and stale layout entries
go run ./tools/kanjinexus import backup.json      # replace site/data with an app backup
go run ./tools/kanjinexus dict build <jmdict-eng.json> site/dict   # dictionary files (CI does this)
go run ./tools/kanjinexus dict fill  <jmdict-eng.json>             # add missing meanings to site/data
go run ./tools/kanjinexus kanji build <kanjidic2-en.json> <kradfile.json> <radkfile.json> <kanjivg.xml> site/kanji
                                                  # 部首 and component files (CI does this, via tools/kanji-data.sh)
```

To update the starter sample from the app: edit it in the browser, then **💾 Data → Download .json**. Run `import` on the file, then `lint`, and commit. The Go formatter and the app's serializer produce identical bytes, so diffs only show real changes.

### Code layout

```
site/
  index.html  stats.html  drill.html     markup only; each loads one module from js/pages/
  js/c8/theme/                           concatn8 family theme (tokens, shared components, font); a copied release, never edited here
  css/brand.css                          Kanji Nexus's colours in that theme
  css/app.css                            styles several pages share (map switcher, Anki import, kanji
                                         details: breakdown, chips, lookup links, kanji pop-up)
  css/{map,stats,drill}.css              page-specific styles
  data/*.json                            starter sample
  js/core/
    constants.js   tags, link types, palette, storage keys, dictionary URLs
    schema.js      normalize, canonical text format, v1 → v2 migration
    graph.js       derived read-only index (parents, children, links, clusters)
    ops.js         every data mutation (add/rename/delete/link/rescan, reading hints)
    store.js       owns the maps and the open doc: load/migrate, undo/redo, persist, import/reset/wipe, cross-tab sync
    db.js          IndexedDB wrapper (maps + workspace), in-memory fallback
    maps-ui.js     map switcher, Manage maps dialog, downloads
    examples.js    example sentences: normalise, highlight, attach to the words a sentence contains
    srs.js         SM-2 scheduling and progress storage, the daily plan, today's progress
                   and the forecast
    decks.js       the drill's decks: filters over cards (kind, map or cluster, component
                   family, status, tags, direction), checked, and the saved list (pure)
    progress.js    the drill's feedback: day streaks, milestones, the session summary and
                   the backlog after a break (pure, plus the log of active days)
    drill-sync.js  what Google Drive sync carries besides the maps (the choices on this
                   device) and the merges of the day log, saved decks and settings (pure)
    hub.js         Kanji Nexus's side of the page shell: deep links, Back to drill, map
                   switcher, its Data panel blocks (and plugins' blocks), Anki import, sync plugins
    kanji-info.js  kanji breakdown: 部首 and component names, kanji sharing a component,
                   the drill's component cards and 部首 line (pure), and loading site/kanji/
                   (built at deploy, not committed)
    breakdown-view.js  the breakdown and its lookup links as HTML, shared by the map
                   inspector and the kanji pop-up
    kanji-fill.js  KANJIDIC2 readings for kanji with none: fills (pure), the readings a
                   kanji lacks, and the watcher that fills new kanji as part of their edit
    kanji-popup.js the kanji pop-up (Stats & Index, SRS drill): view-only details in a
                   shared modal / bottom sheet
  js/c8/           shared concatn8 modules, copied from a ccn8-caleb/concatn8-modules
                   release; never edit them here (CI checks, tools/check-copy.sh)
    web-core/      prefs.js (language + theme), ui.js (toasts, modals, sheets, menus,
                   tooltips), icons.js (Lucide, ISC), pwa.js (service worker, install), util.js
    japanese/      kana.js (romaji → kana in reading fields), ime.js (reading from IME
                   composition, Enter-to-next-field), dict.js (JMdict lookups)
    drive/         auth.js (Google sign-in), files.js (Drive app-folder files),
                   sync.js (push/pull/conflict decision)
    shell/         hub.js (page shell: nav, tab bar, ⋯ sheet, Data panel frame, version
                   footer)
    sw/            core.js (the service worker, loaded by site/sw.js)
    config.js      Kanji Nexus's settings for them: storage prefix, default language,
                   theme colours, service worker, dictionary location, Google client ID,
                   the shell's pages, version and credits
  js/pages/        stats.js, drill.js, map/{main,canvas,inspector,breakdown,layout}.js
  js/sync/         transfer/sync plugins (see below)
  js/cleanup/      Clean up this map: scan.js (pure: find issues, apply fixes), ui.js (dialog)
  js/import/       Anki import: anki-ui.js (dialog), anki-parse.js (pure: fields, furigana,
                   scheduling → SRS), anki-worker.js (zip + zstd + SQLite off the main thread),
                   vendor/ (sql.js, fzstd; cached on first use, not precached)
tools/kanjinexus/  Go CLI for site/data, and the dictionary and kanji files CI builds;
                   radicals.json is the 部首 name table (the one hand-edited copy)
```

Some rules the code follows:

* Pages read data from `store.graph` and change it only through `store.edit((doc) => ops.…)`. That one path gives undo, persistence, and re-rendering on every page and in other tabs. `store.amend(fn)` is the same without a new undo step, for a change that belongs to the last edit (the KANJIDIC2 readings `core/kanji-fill.js` adds to new kanji).
* Each page starts with `const { store, focusId } = await initPage('<id>')`.
* Pages link to each other with `?focus=<node id>`. Node IDs are `k:<kanji>` and `w:<word key>`.

#### Adding a page

1. Add `{ id, ja, en, tipJa, tipEn, file, icon }` to `shell.pages` in `js/c8/config.js`.
2. Create the HTML with the standard header slots (`#nexus-hub-slot` for navigation, `#nexus-hub-controls` for Data/language/theme), and load `js/c8/theme/tokens.css`, `js/c8/theme/base.css`, `css/brand.css`, `css/app.css` (in that order) and your module.

#### Adding a sync or transfer method

Plugins live in `js/sync/` and are listed in `js/sync/index.js`. A plugin exports `{ id, install(ctx) }`. It adds buttons to the Data panel with `ctx.registerDataAction(...)` and works only with whole snapshots: the open map (`ctx.store.exportText()` / `ctx.store.importData()`) or any map by id (`store.maps`, `store.getMapDoc(id)`, `store.putMapDoc(id, doc)`). Removing a plugin from the list removes the feature, with no other code changes.

#### Storage keys

Maps live in **IndexedDB** (database `kanji-nexus`): store `maps` (one record per map: id, name, doc, timestamps) and store `meta` (`workspace`: map order, the open map, deletions for sync). Everything else is in `localStorage`:

| Key | Contents |
| --- | --- |
| `kanji_nexus_srs_v1` | drill progress by card: the node ID for Kanji → Reading (`c:` + the shape for a component card), `r:` + the node ID for Reading → Kanji (shared by all maps). Each record: SM-2 state, `at` (last review), `intro` (first review), `imported` (from Anki, until reviewed here) |
| `kanji_nexus_srs_meta` | `{ resetAt }`: when progress was last reset (sync drops older reviews) |
| `kanji_nexus_drill_scope` | drill on this map or all maps |
| `kanji_nexus_drill_settings` | `{ newPerDay, reviewCap, showStreak, updatedAt }`: the drill's daily settings and when they last changed (this device; synced if chosen) |
| `kanji_nexus_drill_days` | the drill days with at least one rating (day numbers, the latest 400), for the streak (this device; synced with progress) |
| `kanji_nexus_drill_decks` | saved decks: `[{ id, name, filters, updatedAt }]`, filters as in `core/decks.js`, `updatedAt` the last save (this device; synced if chosen) |
| `kanji_nexus_drill_decks_removed` | `{ deck id: time }`: deleted decks (the latest 200), so a sync can't bring them back |
| `kanji_nexus_drill_session` | the saved drill session (`v: 2`; the deck's filters, queue of node IDs, count, the summary's numbers, flipped). Sessions from before 0.8.0 are dropped once; a session's single `tagFilter` (0.7.4 and earlier) is read as `tags` |
| `kanji_nexus_return_to` | *sessionStorage*: this tab's map was opened from the drill (shows **Back to drill**) |
| `kanji_nexus_drill_view` | *sessionStorage*: the drill was left for the map mid-session, so it reopens on the session, not its home page |
| `kanji_nexus_lang` / `kanji_nexus_theme` | interface preferences |
| `kanji_nexus_map_view` | map toggles (reveal all, readings, auto-link, auto-create) |
| `kanji_nexus_map_camera:<map id>` | last position and zoom of each map on this device |
| `kanji_nexus_gdrive` | Drive sync state (enabled, index file, per map, for drill progress and for the drill's other data: file id, last synced version and content hash) |
| `kanji_nexus_gdrive_sync` | `{ progress, decks, settings }`: what Drive sync carries besides the maps (this device) |
| `kanji_nexus_gdrive_token` | current Google access token (expires in about an hour) |
| `kanji_nexus_unsaved` | a map whose save was still in progress when a page closed; replayed into IndexedDB on the next load, then removed |
| `kanji_nexus_data_v2` | 0.6.0–0.6.2 data; read once to migrate into a map and never written |
| `kanji_nexus_data_v1` | older data; read once for migration and never written |

### Versions and releases

* **Branches:** work happens on feature branches merged into **`development`**, which collects the next release. Pushes and PRs to `development` run the checks (lint, formatting, unit tests, changelog entry) but never deploy. A release is a PR (or fast-forward) from `development` into **`master`**; every push to `master` builds and deploys to GitHub Pages.

* **App version:** semver, in `site/js/core/version.js`. To release, bump `APP_VERSION` and add a `## [x.y.z]` entry to [CHANGELOG.md](CHANGELOG.md). CI refuses to deploy a version that has no changelog entry.
* **Build id:** at deploy, `bh static stamp` (from build-helpers) stamps the commit hash and date. The app shows both at the bottom of the 💾 Data panel and the ⋯ sheet (e.g. `v0.5.0 · build e9a6960 · 2026-11-24`). The first time a device opens a new version, it shows an "Updated to vX.Y.Z" notice linking to the changelog.
* **What's live:** `curl -s https://kanjinexus.concatn8.com/ | grep app-version` prints e.g. `0.5.0+e9a6960c1b2d`. In the browser console, `KANJI_NEXUS_VERSION` shows the same.
* **Cache-proof deploys:** the same script appends `?v=<build>` to every CSS/JS URL and import, so Cloudflare and browser caches can never mix files from two deploys. It also writes the offline precache list into `sw.js`. It only runs on CI's copy of the site; locally everything stays unversioned (`dev build`).

---

## Credits and licence

Kanji Nexus is [MIT licensed](LICENSE). It's part of the [concatn8](https://concatn8.com) family of apps, alongside Reibun, Avalon, Shaberi and Katachi.

- **Dictionary:** [JMdict](https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project), property of the Electronic Dictionary Research and Development Group, used under its [licence](https://www.edrdg.org/edrdg/licence.html) (CC BY-SA 4.0), via [jmdict-simplified](https://github.com/scriptin/jmdict-simplified).
- **Kanji breakdown:** [KANJIDIC2](https://www.edrdg.org/wiki/index.php/KANJIDIC_Project) and [KRADFILE/RADKFILE](https://www.edrdg.org/krad/kradinf.html), property of the Electronic Dictionary Research and Development Group, used under its [licence](https://www.edrdg.org/edrdg/licence.html) (CC BY-SA 4.0), via jmdict-simplified; [KanjiVG](https://kanjivg.tagaini.net) © Ulrich Apel, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
- **Font:** a Latin subset of [Inter](https://rsms.me/inter/) (SIL Open Font License, `site/js/c8/theme/inter-LICENSE.txt`).
- **Icons:** [Lucide](https://lucide.dev) (ISC).
- **Bundled libraries:** [d3-force](https://d3js.org/d3-force) (ISC) for layout; [sql.js](https://github.com/sql-js/sql.js) (MIT) and [fzstd](https://github.com/101arrowz/fzstd) (MIT) for Anki import, loaded only when you import.
