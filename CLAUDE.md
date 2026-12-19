# Standards Trainer — project context

A React PWA that tracks **jazz repertoire**: which tunes you know, how well,
and what to review before it fades. The 8th tool in the **Fretworks** toolbox
(sibling to Chord Trainer, Focused Chord Trainer, Triad Trainer,
DiatonicChordsTrainer, MelodicMinorTrainer, AlteredTrainer, Circle of Fifths).
Single dev + end user: Zak. The goal it serves is concrete — turn up to a jam
and be able to call a tune.

## What it is for — and what it is not

**It accompanies other practice apps; it does not replace them.** Zak practises
with iReal Pro, forScore and a Real Book. Those hold the music — charts,
backing tracks, tempo, keys. This app is the logbook beside them, with three
jobs, in Zak's words: keep track of which standards **need a refresher**, which
are **currently being learnt**, and which are **done learning** — so the
repertoire grows without anything being forgotten.

So features that belong in those apps do not belong here: no chart editor (the
bar grid and form templates were removed in October 2026 for exactly this
reason), no play-along, metronome or transposition. Before proposing a feature,
ask whether it serves one of the three jobs or duplicates the other apps.

- Toolbox-wide conventions (git-dep workflow, multi-zone, single PWA,
  verify-in-prod, naming): the Fretworks root `CLAUDE.md`.
- The app shell, SRS engine and UI primitives are lifted from
  **Focused-Chord-Trainer**. When changing shared behaviour, check that repo
  first — it is the reference implementation.

## The constraint that shapes everything

Real Book charts are under copyright. `data/tunes.js` ships each tune's
**facts** — title, composer, usual key, form, bar count, feel, tempo range —
because facts are not copyrightable. The melodies and the changes are **not**
shipped and must never be added — they live in the apps Zak already uses.

`scripts/verify.mjs` enforces this: a `changes`/`chart`/`melody`/`chords` field
on a tune, or something that looks like a chart in a prose field, fails the
build check. That is not paranoia — it is the one mistake that would turn this
repo into a licensing problem, and it is exactly the kind of "helpful" edit a
future session might make.

## Data model

Prefix **`js_`** (`lib/store.js`). Load-bearing twice: `ProgressBackup` exports
by prefix, and the shell's `/backup` screen sweeps every key on the origin — so
this app is covered by both with no extra wiring.

- `data/tunes.js` → `CORE_TUNES` (56, facts only), `TIERS`, `SKILLS`.
  Reference data, never written to. **Array order is the curriculum** — the
  verify script asserts tiers never go backwards. Each tune also carries
  `facts[]` and `guitar[]` — see *Facts and guitar notes* below.
- `js_active` — tune ids taken on. A core tune is **inert until activated**, so
  browsing the path costs nothing and the queue can't open with 100 cards.
- `js_srs` — answers and schedule keyed `` `${tuneId}.${skill}` ``, each card carrying its
  own answer log (`hist`) — see *The answer history* below. There is no
  separate history key, so backup and sync carry it with no extra wiring.
- `js_notes` — free text per tune (which recording, which iReal Pro chart, a
  fingering, the intro).
- `js_custom` — tunes the user added, same shape plus `custom: true`.
- `js_next` — **Up next**: tune ids Zak plans to learn, in the order added.
  A list, not a schedule — nothing is created for them. Activating a tune
  removes it (`activate` in App).
- `js_settings` — the review rules, `{ got, almost, shaky, solid, maxGap }`
  (see *The rules* below). Absent reads as `DEFAULT_RULES`; a change saves
  all five already made consistent (`normRules`), and Reset removes them.
  Old installs hold only `{ maxGap }` from the refresher-ceiling setting,
  which the rules read unchanged.
- `js_tunesort` — the Tunes list's layout, `'group'` (stages / tiers) or
  `'az'`. Read inside the component, never at module load.
- `js_skills` — `{ tuneId: ['changes', 'form'] }`: the skills that count for a
  tune, stored **only for tunes where some are switched off** (back to all four
  removes the entry; dropping the tune removes it too). See *Which skills count
  for a tune* below.
- `js_charts` — **retired** with the bar grid. `lib/migrate.js` runs once from
  App's load effect: any grid with something typed in it is written into that
  tune's notes as plain text (`A: | Cm7 | F7 | … |`, four bars a line, a
  `-` for an empty bar), then the key is removed. Idempotent — a note that
  already holds the text is left alone, so a second device that also had the
  grid cannot double it. verify.mjs pins that.

**Cards are created lazily, not on activation.** `dueCards()` treats a missing
`js_srs` entry as fresh-and-due, so activating a tune writes nothing to the
schedule. That means no storage churn, and the `SKILLS` list can gain a fifth
skill later without a migration — every existing tune simply grows a new fresh
card. Do not "fix" this by eagerly writing four entries.

## Spaced repetition

`lib/srs.js`. A **card** is one skill on one tune — the changes to a tune you
play weekly stay solid while its head quietly comes due. Three answers (Got
it, Almost, Shaky), and since late November 2026 **not SM-2**: five numbers
the user can see and change in Settings. The other trainers keep the
two-answer SM-2 engine on purpose: drilling a chord or a shape really is
flashcard-like.

### The rules

Each skill has a **gap**: the days until it comes back. A new skill starts at a
1-day gap, and each answer sets the next one (`updateSRS`; the table in its
comment is the spec):

| answer | next gap | default |
|--------|----------|---------|
| Got it | gap × `got`, at least gap + 1 | × 2.5 |
| Almost | gap × `almost`, at least gap + 1, never above Got it | × 1.5 |
| Shaky  | **the days you pick** (1 to Solid − 1); with no pick, `shaky` days, never later than Almost | 1 day suggested |

No gap passes `maxGap` (60; 0 = no limit). A skill is **solid** once its gap
reaches `solid` days (14); a tune is learned when every counted skill is solid.
With the defaults: Got it every time → 3, 8, 20, 50, 60 days, solid at the
third answer (day 11); Almost every time → 2, 3, 5, 8, 12, 18, solid at the
sixth (day 30). The Guide's example — Shaky, Shaky, Almost, Almost, Got it,
Almost, Got it, Got it — is solid on day 27 and back on day 117.

Why it replaced SM-2-with-an-Almost (Zak, November 2026):
- **The bug he found.** Got it on a skill with no Got it in its current run
  (new, after a Shaky, after only Almosts) used SM-2's first step — tomorrow —
  while Almost waited 2–6 days. After Almost, Almost, Got it said 1 day and
  Almost 4. verify.mjs now checks Shaky ≤ Almost ≤ Got it for every gap up to
  400 days under a grid of rule settings, so it cannot come back.
- **It needed perfection.** Almost never counted toward solid (only three Got
  its in a row did), so a tune you always get through with slips could never be
  learned. Zak: you do not need to be perfect to call a tune. Almost now moves
  every skill forward, more slowly.
- **It could not be shown or edited.** The hidden ease factor and "three in a
  row" had no honest one-line explanation. Five numbers do: Settings lists
  them, the Guide prints them (with worked examples from `rulesExample`), and
  every answer button says what it will do.

### Shaky asks how many days

Tapping Shaky does not save straight away: it asks **"Back in how many
days?"** (`components/ShakyPicker.jsx`), because how bad it was is the
player's call and not every shaky tune wants tackling tomorrow (Zak, December
2026). The choices (`shakyChoices`) are a spread under Solid — 1 · 2 · 3 · 5 ·
7 · 10 · 13 with the defaults — always including the suggestion (the `shaky`
rule, lit) and the top one, `maxShakyDays` = Solid − 1. Cancel goes back to
the buttons with nothing saved. The Shaky button reads "you pick" instead of a
date.

- **The pick becomes the gap**, so the next answer grows from it: Shaky in 5
  days, then Got it → 13, Almost → 8. A mild Shaky recovers faster than a bad
  one.
- **Never solid.** The pick is held under Solid, so a Shaky cannot make a
  skill solid. It is stored on the answer as given (`days` on the history
  entry, Shaky only) and clamped by the rules in force on every replay, so a
  pick survives a change of Solid and comes back if Solid goes back up.
- **No pick = the old rule.** Answers given before this (and an entry whose
  pick is removed) use the suggestion, never later than Almost — so the
  Shaky ≤ Almost ≤ Got it check still holds for it. A pick is the player's
  judgement and is taken as given; it can outlast an Almost.
- **Where it shows.** Today's rows (the row then reads "↺ Shaky · back in 5
  days"), the tune page (which lights today's pick when asked again; picking
  again replaces it, still one answer a day), and the History editor, which
  shows the day buttons whenever Shaky is chosen. History rows read "↺ Shaky
  · 5 days". `editAnswer`'s `days`: left out keeps the pick, null goes back to
  the suggestion, a number replaces it; turning a Shaky into anything else
  drops it.
- Settings' Shaky row is now the **suggested** gap; the Guide says it asks.
- The picker's buttons have 3 px gaps so seven across stay 44 px wide even
  with Large text.

verify.mjs pins all of it: the choices under a grid of rules, the pick as the
gap from any gap up to 400 days and never solid, nonsense picks falling back
to the suggestion, growth after a pick, preview = tap, the edit rules, and the
re-clamp under other rules. Its random answer runs now include picks — and,
for the first time, Shakys at all: its generator returned `seed % n`, whose
low bits repeat in a short cycle, so a pick from four answers never landed on
the fourth. It now uses the high bits (`seed >>> 16`).

Details that matter:
- **`normRules`** makes any stored or typed set consistent: each number in
  range (`RULE_LIMITS`), Almost ≤ Got it, Shaky < longest gap, Shaky < Solid ≤
  longest gap. Garbage falls back to the default. App saves the normalised
  version, so Settings never shows one thing and schedules another.
- **The buttons show the outcome** ("in 8 days", "tomorrow") via
  `previewAnswer`, which *is* `gradeCard` without saving — the button cannot
  disagree with the tap. verify pins that for 300 random cards.
- **The schedule is the history replayed under the current rules, on read.**
  `withRules(srs, rules)` (memoised in App) replays every card; grading and
  history edits still go to the raw cards. So a Settings change moves every
  tune at once, needs no migration, and never touches an answer. A card with no
  listed answers (only a `base`) is judged by its gap, and its due day pulled
  in to the longest gap (`capDue`). `learnedOn`/`tuneStage`/`learnedTimeline`
  /`groupByStage` take the rules too — "learned" is a replay.
- **Existing progress moved when this shipped**, once: every card's next date
  was worked out again from its answers, and some tunes became learned because
  their Almosts now count. Nothing stored was rewritten.
- **The answers are the jam test**, not perfection. Got it = you could call it
  tonight: through the form from memory, no stopping; small slips you play
  through are fine. Almost = got through, but needed a peek, a restart or a
  slower tempo. Shaky = couldn't get through. The Guide has a skill-by-skill
  version.
- **Storage.** History entries are `{ d, g, ok, t }`: `g` is the answer, `ok`
  (true only for Got it) is kept so an old two-answer device reads an Almost
  as a Shaky; `t` is when it was given (ms), for Recent answers. Entries saved
  before have no `t` (and the oldest only `ok`, read as Got it / Shaky by
  `gradeOf`). An edit keeps the entry's `t`; re-answering the same day
  replaces it with a new one. Old cards still carry SM-2's `ef`/`reps`;
  nothing reads them any more.

**A day is the phone's own calendar day** — `todayStr()` reads the local
date — and `addDays` does calendar arithmetic on the day strings in UTC (see
the root CLAUDE.md, *Dates in the SRS trainers*). Zak saw "Last played today"
on tunes he had played the night before: `todayStr()` used to be the UTC date,
so the day rolled over at 5pm in California and 8am in Singapore. Answers saved
under that rule keep their dates (a few late-evening ones in the Americas are
filed a day ahead); they can be moved in History if it matters.

**One answer per card per day** (`gradeCard`). Zak found that tapping Got it
several times on a tune's page kept pushing the next review further out —
every tap was a fresh SM-2 success. Now a repeat tap the same day *replaces*
that day's answer, so it counts once, and tapping another button changes
today's answer rather than adding one. `ungradeCard` takes today's answer back
(to no card at all, if it was the first). `last`/`lastG` are how the tune page
knows to light the chosen button.

### The answer history

Zak asked to see past answers and to fix or delete them. So a card keeps
`hist` — `[{ d: 'YYYY-MM-DD', g, ok, t }]`, at most one per day — and its
schedule (`interval`, `nextDue`, `solid`) is **never stored independently of
it**: every change goes through `replay(base, hist, edits, rules)`, which folds the
engine above over the log in date order, each answer dated its own day
(`updateSRS` gained an `on` date for exactly this). Editing an old answer —
result, day, or both — or deleting it therefore re-derives the schedule as if
the history had always read that way. A mis-tapped Got it from last week stops
holding a skill out of the queue the moment it is corrected.

- `base` is where the replay starts: `null` for a card first answered with the
  log in place, otherwise the running state the card had before it. Answers
  from before the log existed were only ever stored as that state, so they are
  **never itemised**, and are not invented now. Do not "recover" them from
  `reps`/`seen` — a fabricated entry would be editable, and editing a guess
  would corrupt a real schedule.
- But the base **must be visible and removable.** The first cut only
  mentioned it in a footnote, and Zak deleted every listed answer on Boogie
  Woogie Bugle Boy only to find its Changes still solid, 38 days out: the taps
  behind it were made under the old count-every-tap bug, before the log, and
  nothing on screen could reach them. So History ends with an **Earlier — not
  saved one by one** row per skill that has a base (`earlierAnswers`, showing
  `base.reps` as "✓ 4 in a row"), with **Clear** (two taps): `clearEarlier`
  drops the base, leaving the listed answers alone — or no card at all, so the
  skill reads not started. Clearable, never editable.
- The previous version stored `prev` (the state before the latest answer).
  `historyOf()` reads that shape as one recoverable entry on top of `prev`, and
  older cards as a bare `base`; both convert on their next change, never on
  read. verify.mjs pins that a converted card's schedule does not move.
- `seen` = `base.seen` + answers on record + `edits`. Sync settles two devices
  that both changed a card by more-`seen`-wins, so an edit bumps `edits`: a
  corrected history must not lose to an older, uncorrected copy. A delete
  removes one entry and adds one edit, so `seen` never goes *down* on either.
  The Undo straight after answering is not an edit and does lower it, as before.
  `clearEarlier` carries `base.seen` into `edits` for the same reason.
- Edits refuse a future day, and moving an answer onto a day that already has
  one replaces it (the editor warns first) — still one per day.
- A save that changes nothing does not count as an edit (`AnswerHistory`
  checks before calling), so idly opening and saving cannot inflate `seen`.

verify.mjs re-derives the schedule independently (a plain fold of `updateSRS`)
for 400 random answer runs, then flips, moves and deletes a random entry of
each and checks the card against that fold every time.

**Where it shows.** The tune page's **History** panel (`components/AnswerHistory.jsx`),
under the four skills: newest first, one heading per day, Edit opens an inline
editor (Got it/Almost/Shaky, a date input capped at today, Save, Delete — two taps).
A confirmation line after each change reads the new next review back from the
schedule. Progress has **Recent answers** across all tunes, read-only, tapping
through to the tune — an answer is edited next to the other skills it is
scheduled with, not from a list of strangers. It is newest first by the
answer's time (`t`), not by day alone: sorting by day left a day's answers in
the order the tunes were taken on, so after eight answers in a day a new one on
a tune further down never appeared (Zak). It shows eight, then **Show 20 more**. A day string parses as UTC
midnight, so `dayLabel()` formats it in UTC; formatting one in local time puts
it on the previous day anywhere west of Greenwich. The Progress forecast's weekday letters
had exactly that bug and now pass `timeZone: 'UTC'` too.

Feedback, because a tap that leaves no trace reads as a tap that did not
register: the tune page lights the chosen button and adds a "Saved for today —
next review …" line with Undo; on Today the answered row turns into a line
with the result, the next review and Undo (see Tabs).

`tuneIsReady()` = all of the tune's skills (four, unless some are switched
off) solid — the gap has reached `rules.solid` (14 by default). That drives the
Progress tab's headline number: how many tunes you could actually call tonight.

### Stages: learning, in repertoire, needs a refresher

The app's three jobs as data (`tuneStage` in lib/srs.js; labels, colours and
`groupByStage` in components/TuneStatus.jsx, shared by the Mine list, Progress
and the tune page's badge so they can never disagree):

- **learning** — never learned.
- **repertoire** — learned, nothing due, every skill solid.
- **refresher** — learned, and something is due or a skill is no longer solid.

**"Learned" is a fact about the past.** `learnedOn()` replays each skill's
answers in date order and finds the first day all four were solid together;
`tuneIsReady()` only says whether they are solid *now*. Using the latter was
the obvious way and is wrong: one Shaky would drop a known tune back to
"learning", which is not what happened — it needs a refresher. Because it is a
replay of the history, editing or deleting answers moves it (verify pins that
deleting the answer that completed a tune un-learns it). `on` is null for a
tune that was already solid before the history was kept.

**Repertoire growth** is built on it: `learnedTimeline()` lists every learned
tune with its day, newest first, undated ones last, and `learnedThisMonth()`
counts the current calendar month. Progress shows both ("4 tunes learned · +2
this month" over the list), and the tune page says "Learned Fri, Oct 9" (or
"before the history was kept") under the composer. Nothing is stored: it is a
replay, so it follows any edit to the history, and a later slip neither removes
a tune from the list nor moves its day (verify pins both).

Learning tunes stay in Today like everything else — Zak's call. **Up next** is
the fourth group in Mine (between learning and repertoire), and it is a
planning list, never scheduled.

### Which skills count for a tune

Not every tune needs all four. On a vocal standard you only ever comp on, say,
Head and Solo would sit in Today forever and keep the tune from ever counting
as learned. The tune page gives each skill an **On/Off**
switch (at least one stays on).

`withTuneSkills(SKILLS, js_skills)` returns the full skills list with a
`forTune(id)` lookup attached, and App passes *that* everywhere `skills` always
went. Every per-tune calculation in lib/srs.js — `dueCards`, `tuneStatus`,
`tuneIsReady`, `learnedOn`, `stats`, `forecast`, `tuneHistory`,
`earlierAnswers`, `lastPlayed` — goes through `tuneSkills(skills, id)`, so the
choice is applied in one place and no screen can forget it; screens that show
all four (the switches, the dot legend, Today's chips) still see the full list.
A plain array, as verify.mjs mostly passes, means "all four". `SkillDots` draws
a switched-off skill as a short dash, so the dots still line up with the
"head · changes · form · solo" legend.

A switched-off skill's **card is kept**: it is simply not due and not counted,
and switching it back on restores it, answers and schedule intact. Because
`learnedOn` replays only the counted skills, switching one off can make a tune
learned (on the day its other skills were all solid) — which is the point.
verify.mjs pins all of this, including that a bad or empty choice falls back to
all four rather than to none.

### Last played

`lastPlayed()` is the latest `last` across the tune's counted skills — the last
day you answered anything on it — shown as "Last played 23 days ago"
(`agoLabel`) on every taken-on tune in the Tunes lists and under the title on
its page. A card saved before days were recorded has no `last` and is skipped
rather than guessed (verify pins it), so such a tune reads "Not played yet"
until its next answer. It deliberately ignores the refresher ceiling and the
schedule: it is the honest measure of what is going stale.

## Tabs

- **Today** 🌅 — everything due, as **one card per tune with its due skills
  on it**, answered in any order. It used to be one card at a time, which made
  the queue choose what Zak practised; he works a tune at a time in iReal Pro
  and wants to pick the tune and the skill. A chip row (All · Head · Changes ·
  Form · Solo, each with what is left) narrows the list to one area across all
  tunes. Tunes are ordered by their most overdue skill (`dueCards`' order,
  never-seen last); skills in their usual order. The set is **snapshotted at
  mount** (as Focused's TodayTab does): grading moves a due date, and without
  the snapshot the row you just answered would vanish and the list would jump.
  An answered row stays in place as one line — result, "back tomorrow", Undo —
  which is also the feedback that the tap registered (the floating toast and
  the 500 ms double-tap lock went with the one-card layout: rows no longer swap
  under your finger). The tune title opens its page; the guitar tip (one per
  tune, rotating daily) and your notes sit behind a tap. Each answer button
  says when it would bring the skill back ("in 8 days"); so does the tune
  page.
- **Tunes** 🎵 — the repertoire. **Opens on Mine once anything is active or
  planned**; the core path is the right first screen exactly once. Mine is
  grouped by **stage** — Needs a refresher · Learning · Up next · In repertoire
  — each in `byAttention` order (due count, then soonest review); tier headings
  there would be chrome, not information. The header counts learned / learning
  / up next. Core and All stay grouped by tier, because there the
  curriculum's shape *is* the point. A **Stages/Tiers | A–Z** toggle beside
  the filter pills swaps any of the three for one alphabetical list (a
  leading "The" ignored, as fake-book indexes do), remembered in
  `js_tunesort`. Every taken-on tune's row says when it
  was last played. Tune detail is pushed from here, not a tab; it carries the
  per-skill On/Off switches.

  **Adding a tune is core path first, your own tune last** — Zak's rule. Mine
  carries **+ Add a tune** in its header, so it never sinks below a long list,
  and it opens the *core path* (with a one-line hint), not a blank form. A
  search in Mine falls through to an **In the core path** group of matching
  presets you have not taken on. "Add a tune of your own" appears only at the
  **end** of Core/All, or when a search finds nothing anywhere — then as
  "Add “<what you typed>” as your own tune", title pre-filled. It is
  deliberately absent from Mine, where it used to sit at the foot: the most
  prominent way to add a tune, and out of reach once the list grew.

  **Every hook must run before the early return that swaps in
  `TuneDetail`** — a `useMemo` below it renders fewer hooks on the renders
  where a tune is open, which is how this shipped broken the first time.
- **Progress** 📊 — tunes you could call tonight, then **Your repertoire**:
  the three stage counts, then every active tune under its stage, grouped and
  ordered exactly as Mine is. One repertoire must not appear in two shapes
  depending on which tab you reached it from. Rows tap through to the
  tune — App holds an `openTune` request that `TunesTab` consumes and clears.
  Then **Repertoire growth** (learned count, +N this month, every learned tune
  with its day), the skill breakdown, the 7-day forecast, and **Recent
  answers** (newest first by time, eight then 20 more per tap, tapping through
  the same way).
- **Guide** 📖 — the four skills, the three stages (and that the app sits
  beside iReal Pro / forScore), how the reviews work — printed from the user's
  current rules, with a worked first month — and a **jam
  mechanics** reference (calling, counting off, head–solos–head,
  comping behind a soloist, trading fours, endings, holding the form). Text
  only, deliberately not tracked: most of it is learn-once rather than per-tune,
  so scheduling it per tune would be noise.
- **Settings** ⚙️ — **How reviews are scheduled**: the five rules (Shaky's
  is the suggested gap the day picker lights), each a
  −/+ stepper with a field you can type into (2.25×, 45 days), quick picks
  for the longest gap (1/2/3/6 months, No limit), a live "what that does"
  example, and **Reset to defaults** (two taps; disabled when already on
  them). The ☕ banner sits above it (the toolbox's standard order); text
  size, `ProgressBackup` and About (build stamp, Update) follow.

## The keyboard and the scroll container

Same fix as Focused Chord Trainer, and needed for the same reason — see that
repo's CLAUDE.md for the full explanation. In short: the app is a fixed `100dvh`
column with its own scroller, `dvh` does not shrink for the keyboard, and the
container is already at max `scrollTop` — so `apply()` pads the scroller by the
keyboard's overlap *first*, then scrolls the field into that room. The window
scroll lock stands down while a field is focused. With Large text the scroller
is zoomed, so the scroll goes through `scrollByScreen()` (see Focused's note).

It matters most for the notes textarea, the search field and the history's
date input. (The chart grid's floating chord keypad, and the
`--kbd-accessory` allowance `apply()` used to make for it, went with the grid.)

## Fretworks integration

Vite `base: '/standards/'`, served as a Vercel zone. Registry key `standards`,
accent violet `#a78bfa`, emoji 🎺, path `/standards/`.

`components/StandardsHeader.jsx` falls back to the local descriptor in
`lib/tool.js` when `toolByKey('standards')` is undefined — which is what makes
the app buildable from a checkout whose design pin predates the registry entry.
**Keep `lib/tool.js` in sync with `fretworks-design/src/tools.js`.** The shell
also needs `/standards` in its `vercel.json` rewrites and in `public/sw.js`'s
`ZONE_RE`.

`@fretworks/design` is a git dep pinned to an exact commit in every consumer's
lockfile, and Vercel builds from the lockfile — so a registry change is
invisible until each consumer is repinned. It fails quietly. See
`Focused-Chord-Trainer/docs/fretworks-rollout.md`.

## Facts and guitar notes

Every tune carries `facts[]` (2–3 researched notes on where it came from) and
`guitar[]` (2–3 things to actually do with it on this instrument). They are
separate fields, and separate panels in the UI, because mixing them buries the
practical half under the trivia. Today shows **one** guitar note per
tune card, rotating by day, so the same tune surfaces different advice on
different days instead of repeating one tip.

**These were researched, not invented, and the next edit must be too.** Every
fact came from a source that was actually read — publication dates, session
dates, personnel, the Chuck Wayne authorship evidence at the Library of
Congress, the Yardley jingle, the Hucklebuck chart run. Where an origin story
is contested (Doxy's name, who Billie's Bounce is named for, whether Bigard
wrote the C Jam Blues melody) the text says so rather than picking a side.
Do not add a fact you have not checked; a plausible invention is worse here
than a gap, because nothing downstream can catch it.

**The October 2026 additions** (fifteen tunes Zak asked for: the swing-era
vocal standards at the end of tier 3, Boogie Woogie Bugle Boy in tier 1, Work
Song in tier 2) were researched the same way, through web search, since the
session's network could not reach Wikipedia or jazzstandards.com directly. Keys
are the ones Zak gave where he gave one; otherwise the original published key
(jazzstandards.com's analysis, or the sheet music). Three form calls are weaker
than the rest and worth checking against a chart:
- **L-O-V-E** as ABAC 32 — no source states the form; it is read from the
  song's structure (the "Love is all that I can give to you" phrase returns to
  the opening).
- **Work Song** as AB 16 — sixteen bars is sourced; splitting it 8 + 8 is
  not a claim from a source.
- **No Moon at All** as AABA 32 — supported only by weak sources.
Boogie Woogie Bugle Boy is filed as a 12-bar blues on the strength of
Wikipedia listing it among well-known twelve-bar songs; its sheet music key is
C.

**The late-October 2026 additions** (Sentimental Journey, Jersey Bounce, As
Long as I Live, Flying Home — Zak's picks, at the end of tier 3, easiest
first) were researched the same way, through web search only: this session
could not reach jazzstandards.com or Wikipedia mirrors directly. Keys: Zak
set Jersey Bounce in F and Flying Home in E♭ (the published sheet music has
them in C and A♭); the other two are the published sheet-music key. The weak
calls:
- **Jersey Bounce** — AABA 32 rests on one aggregator. Its chart peak is
  reported as both number one and number two, and the text says sources
  disagree.
- **Sentimental Journey** — AABA 32 rests on one aggregator; C is the
  published key.
- **As Long as I Live** — F comes from modern editions, not a first printing.
  AABA 32 is from a lead-sheet site, supported by a NYFOS essay that describes
  three A sections and a four-line bridge.
- **Flying Home** — the sextet's studio date is given as 2 October and as
  6 November 1939, so the fact names both.

**The November 2026 additions** (twelve of Zak's picks: All Blues at the end
of tier 1, How High the Moon at the end of tier 4, the other ten at the end of
tier 3, easiest first) were researched the same way, through web search only —
jazzstandards.com still does not resolve from these sessions. Zak gave no keys
this time, so each is the published or fake-book key a source states. Two have
uneven sections, now a `sections` field that verify checks against the bar
count: **The Girl from Ipanema** AABA 8-8-16-8 = 40 (the sixteen-bar bridge is
well sourced) and **Alone Together** AABA 14-14-8-8 = 44 (lead-sheet sites;
the bridge's eight is the remainder). The weak calls:
- **Ain't She Sweet** — AABA 32 rests on one AI-written encyclopedia page; E♭
  is the 1927 edition's key (Musicnotes, IMSLP).
- **Wrap Your Troubles in Dreams** — the AABA shape is jazzstandards.com's
  analysis (seen through search); 32 bars is inferred. Crosby's number-four
  chart peak is one source, and the fact says so.
- **The Girl from Ipanema** — F is the fake-book key; the original record is
  in D♭, and the fact says both.
- **Just Friends** — G is Noah Baerman's analysis on jazzstandards.com; F is
  also common.
- **All Blues** — G is from lesson sites and Wikipedia's category, not a
  primary source; the 6/8 twelve-bar form is Bill Evans's own liner note.
- **How High the Moon** — ABAC 32 by one site, A-B1-A-B2 by jazzstandards.com:
  the same shape labelled two ways.
- **Well, You Needn't** — dated 1944 by most, 1947 by some (the fact says
  "usually dated to 1944"); its bridge's chords are disputed, and the fact says
  that too.
- **Misty** — the lyric's date is given as 1955 and 1959; the fact names both.
- **It Could Happen to You** — Jo Stafford's chart entry is dated July or
  September 1944 depending on the source; the fact says only 1944.

`verify.mjs` catches the mechanical failures only: both fields present, at
least two entries each, nothing under 40 characters (a one-clause note is
almost always an unfinished placeholder), and every tune having at least one
guitar note that mentions something physical about the instrument — a string,
a fret, a position, a voicing. That last check earned its place immediately: it
caught All of Me shipping two notes of general musical advice with nothing
guitar-specific in either.

The copyright guard now also sweeps `facts` and `guitar`. Describing a tune's
harmony is fine; spelling out its changes is not, so the prose check rejects
pipe-delimited bars *and* three or more absolute chord symbols in a row.

## Not built yet (in order)

Each serves one of the three jobs; none duplicates iReal Pro or forScore.

1. **One refresher per learned tune** instead of four: "play it through" →
   Got it, or Almost/Shaky + which skill slipped, and only that skill drops back.
   At 56 tunes × 4 skills the queue is 224 cards; this is the fix for that, and
   the biggest change on the list — discuss with Zak before building.
2. **A link per tune into iReal Pro / forScore**, so a refresher is one tap
   from the chart. Check first whether either app opens a specific song by
   URL; if not, a copy-title button.
3. **"N refreshers due" on the launcher** — needs a hook in `@fretworks/design`.

## Before shipping any change

- `npm run verify` must pass — especially the no-copyrighted-material check.
- `npm run build` must pass.
- Verify at ~393px in the browser; the tune detail, the Mine list and the
  Today list are the screens that matter.
