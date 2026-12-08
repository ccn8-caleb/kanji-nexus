# 001 Drill in daily shares, with a schedule per card and direction

## Status
Decided (2026-12-08)

## Context
Up to 0.7.x the SRS drill puts every due card and every new card into one session. A
map of 650 unseen cards is a 650-card session, "Due Today" counts all of them, and the
progress bar measures the whole backlog, so a first session reads as 0 of 650 with
nothing mastered. The drill also opens straight into a card, offers no way to drill a
part of the deck other than kanji/words and part-of-speech tags, and gives Kanji →
Reading and Reading → Kanji one shared schedule, so answering one moves the other.

Progress is stored per card (`kanji_nexus_srs_v1`, keyed by node id), separately from
any filter, and synced card by card through Google Drive (the later review wins). That
is what makes the changes below possible without migrating anyone's progress.

This record covers the drill work for 0.8.0. It is a record because it changes what a
progress record holds and how a session is made, which every later drill feature
builds on.

## Criteria
- Learners can keep up: a day's work is bounded and predictable.
- Progress is never lost or reset by choosing what to drill.
- Two devices agree, through the existing card-by-card sync, without a new sync file.
- Familiar to people coming from other SRS apps.
- Feedback during a session is about what can be done today.

## Options
**Daily limit**
1. Separate new-cards-a-day and optional reviews-a-day cap (Anki, WaniKani). Reviews
   that fall due are never skipped by default; only new material is rationed.
2. One "cards per day" number. Simpler to explain, but a heavy review day then crowds
   out new cards silently, or new cards crowd out due reviews.

**Directions**
1. Reading → Kanji gets its own schedule. Recognising a word and producing it are
   different skills; each direction is then scheduled on its own evidence. Existing
   progress belongs to Kanji → Reading, the direction almost all of it came from.
2. Keep one schedule for both. No change, but a card answered in the easy direction
   stops coming up in the hard one.

**Radicals and components**
1. Their own card kind (`c:氵`): front the shape, back its name, meaning and the kanji
   in the map that contain it, on its own schedule.
2. Only a 部首 line on the back of kanji cards. Cheaper, but nothing is drilled.

**Streaks**
1. Shown by default, with a clear setting to hide them.
2. Not shown; only the daily goal and milestones.
3. Shown, with no way to hide them. Motivating for some, pressure for others.

## Decision
- **Daily shares, Anki/WaniKani style.** Settings `newPerDay` (default 10) and
  `reviewCap` (default none), for the whole drill on this device, not per deck, so
  switching decks can't start extra new cards. A session is today's share: due reviews
  first (most overdue first, up to what's left of the cap), then up to the day's
  remaining new cards. Practice ahead drills the whole deck past those limits.
- **A drill day starts at 4:00 local time**, as in Anki, so a late session counts for
  the evening it belongs to.
- **Counts come from the progress itself.** A record gains `intro`, the time of its
  first review; "new today" is the number of records with `intro` today, and "reviewed
  today" the records reviewed today that were started before. Because they're fields of
  the records, the counts travel with the existing sync, and two devices can't each
  start ten new cards. Records from before have no `intro` and count as started
  earlier. Anki-imported records are marked `imported` until their first review here,
  so an import isn't counted as a day of reviews.
- **Reading → Kanji has its own schedule**: its records are keyed `r:` + the node id.
  Renames move both keys.
- **Radicals and components are their own card kind**, limited to components two or
  more kanji in the map share, plus a 部首 line on kanji card backs.
- **Day streaks are shown by default, with a clear setting to hide them.**
- **Decks are saved filters over cards**, never separate progress: kind, map or
  cluster, component family, status, tags and direction.
- **The drill opens on a home page** (today's goal, Start/Resume, progress, the
  forecast and the settings), and a session's feedback is about today: "8 / 22 today",
  an end-of-session summary, milestones, and a backlog after a break spread over days
  at the review cap.
- **Forecast**: from the deck and the settings, the day every card will have been
  started, and the reviews expected on each of the next 30 days if reviews go well.

## Consequences
- A first session is ten cards, not the whole map, and the numbers on screen are
  today's.
- Existing progress is kept as it is; nothing is migrated. Saved sessions from before
  (the whole deck at once) are dropped once and planned again (session version 2).
- Reading → Kanji starts fresh for everyone, which is accurate: it was never scheduled
  on its own answers.
- The settings are per device for now; syncing them can come later without changing
  this design.
- The daily counts are per card, not per rating: a card failed and repeated in a day is
  one review.
- Built in steps, one pull request each: the daily plan (this record's core), the home
  page, decks, component cards, then mid-session feedback and streaks, released as
  0.8.0.

## Input
The owner chose each option above on 2026-12-08: Anki/WaniKani-style limits, a schedule
of its own for Reading → Kanji, components as their own card kind, and streaks shown by
default with a clear way to hide them.
