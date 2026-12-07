# CalmCove — progress and hand-off

Last updated: 2026-12-05 (during initial build session)

CalmCove is a calm-first video app: it reproduces the reference video site's layout and
interaction patterns with original branding, plays real videos through YouTube's official
embedded player, but ranks and filters them with its own calm-first algorithm.

- `docs/reference-spec.md` — what was observed in the reference (tagged OBSERVED / INFERRED / IMPLEMENTATION CHOICE)
- `docs/ranking-spec.md` — the ranking contract
- this file — status, decisions, known problems

---

## How to run

```bash
cd calmcove
npm install                 # also runs `prisma generate`
cp .env.example .env        # then optionally add YOUTUBE_API_KEY
npm run db:migrate          # creates dev.db and applies migrations
npm run db:seed             # two demo accounts + the fixture catalogue
npm run dev                 # http://localhost:3000
```

Optional API key: put it in `.env` as `YOUTUBE_API_KEY="…"`. With no key the app runs in
**demo mode** and says so in a banner on every feed.

Other commands: `npm test` (ranking tests), `npm run typecheck`, `npm run build`,
`npm start`.

---

## Demo accounts

| Account | Password | Notes |
| --- | --- | --- |
| `demo@calmcove.app` | `calmcove-demo-2026` | Interests: nature, learning, music. Subscribed, has history, a like, a saved video and a playlist. |
| `tester@calmcove.app` | `calmcove-demo-2026` | Interests: technology. No subscriptions — used to prove account isolation. |

Both are created by `prisma/seed.ts`; the login page also has a "try the demo account" path.

---

## Status

### Done and verified

- **Scaffold**: Next.js 16.5 (App Router) + TypeScript + Tailwind 4 + Prisma 6 + SQLite.
- **Database**: `prisma/schema.prisma` — users, sessions, settings, channels, videos, watch
  events, likes, watch-later, playlists, playlists items, feedback, mutes, interests,
  subscriptions, notifications, API cache, quota ledger. Migrated and seeded.
- **Auth**: local email/password (scrypt), httpOnly cookie sessions, 30-day expiry,
  server-side guards (`requireUser`) on every app route.
- **YouTube layer** (`lib/youtube/`): Data API v3 client with a typed error taxonomy
  (`missing_api_key`, `invalid_api_key`, `api_disabled`, `quota_exhausted`, `network_error`),
  a daily quota ledger charged before each call, per-endpoint TTL caching, batched
  `videos.list`, uploads-playlist reads instead of searches, and a fixture fallback.
- **Ranking engine** (`lib/rank/`): pure, deterministic, explainable; 21 automated tests
  pass (`npm test`).
- **Feed service** (`lib/feed.ts`): candidate gathering per scope (home / subscriptions /
  search / channel / shorts), topic filtering, on-page quota snapshot, notices.
- **UI**: app shell (fixed 56 px masthead, 240 px guide with 72 px collapsed state, mobile
  off-canvas drawer + bottom nav), topic chips, video grid with 16:9 cards, watch page with
  the official IFrame player, calm-ranked up-next, per-video feedback, "Why this video?"
  panel, save/like/subscribe, comments (hidden by default).
- **Failure handling verified in the browser**: missing API key → demo-mode banner.
- **Visual check**: home page screenshotted at 1440 px and reviewed.

### Verified end-to-end (browser + database, not just "it compiles")

Everything below was exercised against a running server with a real browser session
(Chrome over CDP, `tools/cdp.mjs`) and cross-checked against SQLite via
`npx tsx scripts/inspect-db.ts`.

| Check | Result |
| --- | --- |
| Sign-up → session → feed | Passed. New account lands on `/` with the shell, chips and feed. |
| Signed-out access | Every app route redirects (`307`) to `/login`; `/login` and `/signup` return `200`. |
| Missing API key | Demo-mode banner shown on the feed: "no YOUTUBE_API_KEY is set … local fixture dataset". |
| Invalid API key | Banner: "The YouTube API key was rejected. Check YOUTUBE_API_KEY." with an empty state. |
| Quota exhausted (`YOUTUBE_QUOTA_DAILY=1`) | Banner: "Daily YouTube API quota exhausted (102/1 units). Resets at …". |
| Network failure (`YOUTUBE_API_BASE_URL` → closed port) | Banner: "Could not reach the YouTube API. Showing locally cached results." |
| Feedback persists | "Too stressful" stays pressed after reload. |
| Feedback changes the feed | "Not now" removes that video from the feed, and it stays gone after reload. |
| Settings persist | Strictness radio, per-channel cap and exploration share all round-trip (30 % → 0.3 stored → 30 shown). |
| Ranking reflects settings | Feed summary switches to "Strictness: strict" after saving. |
| Two-account isolation | `demo` marked a video "Not now"; `tester` still sees it. `tester`'s history, likes and playlists are empty while `demo`'s are populated. |
| Official player | The IFrame API initialises on the watch page (`player-status` reports "Paused" before interaction) and renders YouTube's own poster/controls. |
| Production build | `npm run build` succeeds; 15 routes, all dynamic. |
| Type check | `npx tsc --noEmit` clean. |
| Ranking tests | `npm test` — 21/21 passing. |
| 1440 px layout | 3 columns, 373 px cards, 16 px gutters, 1168 px content — matches the measured reference. |
| 390 px layout | 1 column, 350 px cards, search field hidden, **no horizontal overflow**; watch page player is 342×192 (16:9). |

### Reference-fidelity fixes applied after measuring

The reference inspection produced 21 screenshots and a 833-line spec. These measured
discrepancies were found in the first CalmCove build and fixed:

1. Grid was 4 columns at 1440 px; the reference is **3** (`--ytd-rich-grid-items-per-row: 3`).
2. Grid row gap 40 px → **36 px** (home) per the measured row pitch of 328 px.
3. Card metadata is now a single line (`channel · views · age`), as in the reference.
4. Chips are borderless flat fills (a 1 px border had been added by mistake).
5. Watch secondary column 402 px → **412 px**; up-next thumbnails **248 px** with an 8 px radius.
6. Player corner radius 12 px → **0**.
7. Action buttons 36 px → **40 px** tall with a 20 px radius.
8. Guide breakpoints corrected: collapses to the 72 px mini guide below ~1313 px, hides below ~792 px.

### Late fixes (closing gaps found during review)

1. **Search filters are real.** Upload date and Duration are no longer disabled buttons:
   they map onto genuine YouTube Data API search parameters (`publishedAfter`,
   `videoDuration`) and the same predicates are applied locally in demo mode
   (`matchesDuration` in `lib/feed.ts`). Verified: `?q=music` → 5 results,
   `?q=music&duration=short` → 2, `?q=music&duration=long` → 0, `?q=music&upload=week` → 0.
2. **Notifications actually fire.** `syncNotificationsAction` previously skipped every video
   published before the subscription was created, which is always true for the fixture
   catalogue, so the feature could never produce a row. It now reports the newest uploads
   per subscribed channel, capped at 2 per channel and de-duplicated. Verified: 3
   notifications created for the demo account, unread badge shows 3, and they persist.
3. **ESLint is clean and the React 19 effects rules are satisfied.** Three
   `react-hooks/set-state-in-effect` errors were fixed rather than suppressed:
   `AppShell` and `Player` now read their `localStorage`-backed preferences through
   `useSyncExternalStore` (module-level stores with `getServerSnapshot`), and the mobile
   drawer closes on link click instead of via a `pathname` effect. Two unused symbols were
   removed. `npm run lint` now reports nothing.

### Additional verification recorded after the first build

| Check | Result |
| --- | --- |
| ESLint | `npm run lint` → clean, 0 errors, 0 warnings. |
| Browser console | 0 errors/warnings/exceptions on `/`, `/settings`, `/shorts`, `/results?q=music`, `/watch?v=…` (captured via `tools/cdp.mjs console`, which reads `Runtime.consoleAPICalled`, `Log.entryAdded` and `Runtime.exceptionThrown`). No hydration warnings after the `useSyncExternalStore` refactor. |
| Guide collapse persists | Toggling moves the guide 240 px ↔ 72 px and the main margin with it; survives reload (`localStorage` = `1`/`0`). |
| Durability across a server restart | After `pkill next dev` and a fresh start: session still valid, 3 notifications and their badge intact, settings unchanged. |
| 390 px overflow sweep | All 10 pages + the watch page: `scrollWidth == 390`, no horizontal overflow, signed in. |

### Verification commands

```bash
npm test                        # 21 ranking tests
npm run typecheck               # tsc --noEmit
npm run build                   # production build
npx tsx scripts/inspect-db.ts   # read-only database inspector
```

Browser helpers used for verification live in the repository root at `tools/cdp.mjs`
(`start` / `open` / `eval` / `shot` / `dom` / `console`). They drive a **private** Chrome
profile under the OS temp directory and never touch the real browser profile. The backing
script that drove the whole build session is `tools/reference/measure-home.js`.

### Not started

Nothing required is knowingly unstarted. Optional extras that were deliberately left off
are listed under "Known problems and limitations" below.

---

## Implementation choices worth knowing

1. **`cacheComponents: false` in `next.config.ts`.** Next 16 enables Cache Components by
   default in new projects. CalmCove is entirely per-user and dynamic, so the simpler
   dynamic-rendering model is used deliberately instead. Every app page sets
   `export const dynamic = 'force-dynamic'`.
2. **Prisma pinned to 6.19.3.** `prisma@latest` currently resolves to an `8.0.0-rc`, and
   Prisma 7+ removed `url` from the schema datasource and requires a native driver adapter.
   Prisma 6 is the stable pair that works with SQLite without a native postinstall.
   (`@prisma/client` and `prisma` must stay on the same major.)
3. **Server actions, not a REST API, for mutations.** All writes live in `lib/actions.ts`
   (`'use server'`), which also means a `'use server'` file may only export async functions.
4. **Pagination is additive, not infinite.** The home feed renders pages `0..N-1` from
   `?pages=N`; "Show more" appends. There is no autoplay-driven infinite feed, and the end
   state is explicit.
5. **Comments are hidden by default** and only fetched (1 quota unit) when the user turns
   them on. The optional comment-toxicity check is off by default and separate.
6. **Exploration is deterministic.** A seeded PRNG (mulberry32, seed =
   `explorationSeed + blockIndex`) picks both the exploration items and their positions, so
   the feed is reproducible and the seed is a documented setting.
7. **No popularity signal.** View and like counts are never ranking inputs.

---

## YouTube API compliance notes

- Only the documented **YouTube Data API v3** endpoints are used. Nothing is scraped, no
  video or audio streams are downloaded, proxied or re-hosted, and no ads are bypassed.
- Playback is **only** through the official IFrame embedded player
  (`components/Player.tsx`, loading `https://www.youtube.com/iframe_api`).
- **Quota** is budgeted in a local ledger (`ApiQuotaUsage`) charged *before* each request
  using YouTube's published unit costs. `search.list` (100 units) is capped per feed build
  and cached for 12 hours; uploads playlists (1 unit) and category charts (1 unit) are
  preferred. When the ledger or the API says the quota is spent, the UI shows a visible
  banner rather than failing silently.
- **Caching / retention**: API responses are cached with short TTLs (videos 6 h, channels
  24 h, search 12 h, playlist items 1 h, charts 6 h, categories 7 d). `purgeExpiredCache()`
  deletes expired rows, keeping storage far inside the 30-day limit in the API Terms.
  Locally stored metadata is refreshed by `ensureVideos()`.
- **No account access.** CalmCove never reads the user's real subscriptions, history or
  feed — the API cannot provide them. Subscriptions, history, likes, saves, playlists and
  preferences are all local rows.
- **No tracking.** No analytics, no third-party telemetry. The only network calls are to
  `www.googleapis.com` and YouTube's player/thumbnail hosts.

---

### Live YouTube Data API v3 — verified with a real key

A real `YOUTUBE_API_KEY` was supplied and the live path was exercised end to end. Every
claim below is from an actual run against `www.googleapis.com/youtube/v3`.

**Raw credential** (`node --env-file=.env scripts/api-smoke.mjs`, 105 units):

| Endpoint | Result |
| --- | --- |
| `videos.list` (2 ids) | 2 items, 280 ms — real titles/durations returned |
| `channels.list` (+`contentDetails`) | uploads playlist resolved (`UU…`) |
| `playlistItems.list` | 3 recent uploads |
| `videos.list?chart=mostPopular` | 1 item |
| `videoCategories.list` | 32 categories |
| `search.list` | 3 items (deliberate 100-unit call) |

**Through the app, in live mode:**

| Check | Result |
| --- | --- |
| Demo banner | Gone. No notices anywhere. |
| Home feed | Real videos with real titles, channels, view counts and ages; no fixture rows. |
| Search (`?q=calm piano music`) | 9 real results, ranked by calm. |
| Channel page (real channel id) | Real channel header + 3 uploads-playlist cards. |
| Watch page (real video) | Real metadata, 10 up-next items, official player mounted. |
| **Actual playback** | Confirmed: after a genuine user click the player state is `Playing` and the position readout advances (`0:12 / 11:53`). |
| Watch-time tracking | `Watched today: 0:27` after ~12 s of playback. |
| Local history | Real video recorded with `isFixture=false`. |
| **Quota accounting** | First feed build cost **209 units**; a full reload of the same feed cost **0 additional units** (served from cache, ledger unchanged). |
| Local store after live use | 55 videos, 46 channels cached. |

**Explainability on real data.** The "Why this video?" panel shows the true components, e.g.
`relevance 63% × calm 100% × freshness 73% = 0.4602`, with `−0.180 Your past "too stressful"
feedback`, `−0.240 You have watched a lot of music recently` and `+0.350 Calm / educational
signal`. The feedback and anti-rut rules are visibly acting on live candidates.

**Bug found and fixed during this test.** Re-opening the same watch page created a new
history row each time (four rows for one video). `recordWatchAction` now keeps **one history
entry per video**, moving the existing row to the top instead of duplicating — which also
makes the write idempotent against React's development double-invoke. Existing duplicates
were collapsed (`scripts/dedupe-history.ts`: 17 rows → 8). Verified: loading the same watch
page twice still yields exactly one row.

**Autoplay note.** Enabling the autoplay setting passes `autoplay=1` to the embed, but a
fresh browser profile blocks unmuted autoplay until the page has user activation — that is
Chrome's autoplay policy, and the player correctly reports `Paused` rather than pretending to
play. Playback starts normally on a real click.

The API key is read server-side only and is never printed by these scripts;
`scripts/api-smoke.mjs` outputs lengths and results, never the credential.

### Hindi and Marathi support

Added after the live-API test showed the English-only lexicon letting Indic content through
untouched (a Hindi news video in the Education chart received no language penalty).

**Ranking (`lib/rank/lexicon.devanagari.ts`)**

- Hindi and Marathi lexicons for outrage, fear, clickbait and positive signals, plus
  topic keywords for news, politics, crime, nature, music, food, craft, learning, calm,
  space, technology, sport, comedy and gaming.
- Devanagari matching is **script-aware**: English entries match as substrings, Devanagari
  single words match as a *prefix of a whole token*. That catches inflections
  (`खतर` → खतरनाक) while avoiding mid-word false positives (`डर` inside `अंडर`).
- Hindi and Marathi share the script, so both lists are applied to Devanagari text and the
  matched phrases are de-duplicated, which prevents double counting.
- `guessLanguage()` scores Hindi vs Marathi function words. It is a heuristic and is
  reported as a guess; a tie resolves to `hi`.
- Two genuine false positives were caught by the new tests and fixed: the Hindi postposition
  `में` ("in") was a politics keyword and matched nearly every Hindi sentence, and Marathi
  `पक्ष` ("party") is a prefix of `पक्षी` ("bird").

**Scope note.** The interface is deliberately **not** translated. The request was for the
ranking algorithm to understand these languages, so the UI stays English and only the
scoring is language-aware.

**Tests**: `tests/rank.i18n.test.ts` adds 15 tests (36 total) covering Hindi and Marathi
calm scoring, Devanagari matching precision, script and language detection, topic
inference, the sensitive-content allowance in Hindi, and determinism on Devanagari input.

**Removed during the scope correction.** A UI-translation layer (cookie locale,
`LocaleProvider`, a masthead language switcher) and a language-preference setting with
locale-aware search queries were built and then reverted, because the ask was only for the
algorithm to understand the words. What remains is the lexicon, the script-aware matching,
the topic keywords and the tests. One consequence worth knowing: Indic content reaches the
ranker through your own Hindi/Marathi searches, your subscriptions and the up-next pool —
CalmCove does not yet *search* in those languages on its own. That is the natural next step
if the feed itself should surface Indic content.

### Fix: the "whale facts" report

A user searched for *whale facts* and got "Deep Sea Nightmares" and a bloody whale
thumbnail at the top. Reproducing it against the live API (`scripts/rank-diagnose.ts`, which
runs a real search through the real ranker) showed the algorithm was not merely lenient — on
that query it was working **backwards**. Four separate defects:

1. **Latin entries matched as substrings.** "warm" matched `war`, "families" matched `lie`,
   "familiar" matched `liar`, "deadline" matched `dead`. The practical effect was that
   *"Are Whales Smarter Than We Think? | Narrated by David Attenborough"* was tagged as
   **conflict** content and took the full sensitive-topic penalty, while genuinely
   distressing titles were barely touched. Latin single words now match whole words plus the
   plural, and `collapseRedundant()` stops one word counting twice via singular and plural
   entries.
2. **Distress was too cheap and could be cancelled.** One fear word cost `0.06` and a few
   calm words in the description outweighed it. A severe tier was added (`nightmare`,
   `bloody`, `massacre`, …) worth `−0.20` each and **capping** calm at `0.72 / 0.60 / 0.50`
   by strictness, and the `positives` cap was cut from `+0.35` to `+0.20`.
3. **Domain terms were misread as distress.** "Killer whale" tripped the severe tier on a
   calm orca documentary. `NEUTRALISING_PHRASES` now suppresses `killer` in "killer whale",
   `blood` in "cold-blooded" and "blood pressure", and `dead` in "dead sea".
4. **Freshness buried evergreen content.** A pure exponential decay gave a one-year-old video
   a freshness of `0.000000`, so every calm documentary scored zero and recent junk won by
   default. Freshness now has a `0.45` floor with a 60-day half-life for search and interest.

**A fifth bug was found by the test suite during the fix:** switching to whole-word matching
required tokenising all scripts, and `\p{L}` does not match Devanagari combining marks — so
"शिका" was tokenised as `["श", "क"]` and no Hindi or Marathi word could ever match. The
character class now includes `\p{M}`.

**Result on the original query** (live API, `scripts/rank-diagnose.ts`):

| Before | After |
| --- | --- |
| Attenborough documentary: calm 64 %, tagged `conflict` | calm 100 %, tagged `nature` |
| "Most Feared Animal in the Ocean": calm 100 % | calm 55 % |
| "The Entire Ocean Is Terrified of Blue Whales": calm 100 % | calm 40 % |
| Ordering: fear-framed videos first | Ordering: every calm documentary at 100 % on top, fear-framed at the bottom |

**Not fixed, and worth saying plainly:** the *thumbnail* was never analysed and still is not.
The ranker reads title, description and tags only, so a graphic image on a neutrally-titled
video is invisible to it. That needs a vision model or a user-side control like blurring
thumbnails — neither is implemented. See the limitations section.

**Tests**: `tests/rank.regression.test.ts` adds 23 tests (59 total) pinning every defect
above, including the exact false-positive words, the severe cap, the neutralising phrases,
the freshness floor and Devanagari tokenisation.

### Fix: quality signals, and a ranking bug they exposed

A user reported that "facts about goats" surfaced low-view videos from unfamiliar channels
while National Geographic and David Attenborough were missing from "whale facts", and asked
for channel weighting, view counts and the like/dislike ratio.

**Dislikes are not available.** `videos.list` returns `viewCount, likeCount, favoriteCount,
commentCount` — no `dislikeCount`. YouTube removed public dislike counts in December 2021.
`scripts/quality-diagnose.ts` prints the returned field list, which is how this was verified
rather than assumed. The like-to-view ratio is used instead.

**New quality axis** (`lib/rank/quality.ts`), so the score is now
`relevance × calm × freshness × quality`:

| Signal | Weight | Source |
| --- | --- | --- |
| Channel authority | 0.42 | `subscriberCount` (log-scaled) + a curated educational-channel bonus |
| Reach | 0.32 | `viewCount` (log-scaled) |
| Engagement | 0.18 | `likeCount / viewCount`, saturating at 4 % |
| Auto-generated penalty | <= 0.35 | declared AI generation, or a keyword-stuffed title |

Channel statistics are now fetched (`channels.list` `part=statistics`), stored on
`YouTubeChannel` with their own 24 h TTL, and cost 1 quota unit per 50 channels.

**Measured effect** (live API, `scripts/quality-diagnose.ts`):

| Query | Before | After |
| --- | --- | --- |
| whale facts | Nat Geo not in the visible top 12 | Nat Geo #5, Kurzgesagt #3, Casual Geographic #4 |
| facts about goats | an 89.7 K-sub channel with 29 K views ranked above Be Smart (5.9 M) | the same video dropped to #5; an 8.1 K-sub, 1.8 K-view channel to #17 |

**The bug this uncovered — pages were being shuffled, not ranked.** `buildFeed` shuffled the
exploration pool and interleaved it at random positions. On the search page every result is
"exploration" for a user whose interests do not match the query, so the ranking was
effectively ignored: a video with score `0.085` was served above one with `0.175`. The
exploration *quota* is still enforced, but items are now chosen and ordered by score, and
`explorationSeed` breaks only exact score ties. This was almost certainly a large part of why
the feed felt wrong beyond the specific examples.

**Tests**: `tests/rank.quality.test.ts` adds 17 tests (76 total) covering every quality
component, the caps, hidden statistics, and both ordering fixes.

**Still true:** sensational but genuinely popular channels (for example Zack D. Films, 29.9 M
subscribers, 3.4-7.9 % like ratios) still rank highly, because by every available measure they
are popular and well liked. Distinguishing "sensational" from "good" is the calm lexicon's job,
not the quality signal's, and the lexicon does not yet know words like "vomit" or "swallowed
by". Tuning that is the obvious next step if those results still bother you.

### Fix: the Shorts page was always empty

A user noticed the Shorts page said it could not find any shorts, while the home feed was
listing several. Both halves of that were true, and the cause was a single missing branch.

`gatherCandidates` had no case for `scope === 'shorts'`: the subscription branch required
`home || subscriptions`, the interest branch required `home`, and the chart branch required
`home || channel`. So a Shorts feed collected **zero** candidates and rendered its empty
state, while those same Shorts flowed into the home feed through the normal branches.

Fixes:

1. **Shorts now gathers like the home feed** — subscriptions, interest searches and category
   charts — and its interest searches ask YouTube for `videoDuration: 'short'` directly
   rather than fetching long videos and discarding them.
2. **Shorts are excluded from the home and subscriptions feeds**, so they live in one place
   instead of two. This is the "move" the user asked for.
3. The 60-second rule moved into `lib/video-kind.ts` (`isShort`, `isLongForm`,
   `isUnknownLength`) so the feed service and the page cannot drift apart, and so it is
   unit-testable. A video with an unknown length is **not** treated as a Short — guessing
   would put ordinary videos in a vertical column.
4. The Shorts page no longer needs its client-side split, so the dead
   "Not actually Shorts" section was removed.

**Verified in the browser:** home 12 cards / 0 under 60 s, subscriptions 4 cards / 0 under
60 s, Shorts page **10 frames** (previously zero).

### Fix: Shorts could not be paged, and the pool was tiny

A user asked whether they could see more or different shorts. Two causes:

1. **No pagination.** The page called `buildShortsFeed(user.id, 0)` — always page zero, with no
   "Show more". The pool was also built only from fresh API reads (subscriptions, two interest
   searches, two charts), which yielded about ten shorts.
2. **The database already held far more.** 359 videos were cached, **62 of them shorts**, from
   earlier searches and channel reads — and none of them were eligible candidates, because
   `gatherCandidates` only ever looked at freshly fetched ids.

Fixes:

- **Locally cached shorts are now part of the pool.** For `scope === 'shorts'` the feed adds up
  to 200 cached videos whose length is within the Shorts bound. This costs **no quota** — they
  were already discovered by the user's own activity.
- **Paging** via `?pages=N`, with a "Show more shorts" button and an explicit end state
  ("You have seen every short CalmCove found"). Bounded at 6 pages.
- **One gathering pass per request.** Each page previously re-ran the entire gathering, so
  `?pages=6` was slow enough to time out. `runFeedPages` now gathers once and builds every page
  from the same scored pool; the home feed uses the same helper.

**Verified in the browser:** `/shorts` 12, `?pages=3` 34, `?pages=6` **47 shorts** with the
end state shown and the button hidden. Home still shows 0 shorts and pages correctly
(12 → 24 → 36).

**On "different" shorts:** the order is deterministic by design, so reloading shows the same
list. More variety comes from either paging deeper or searching a new topic, which brings new
videos into the pool. A "shuffle" would only reorder items of identical score, so it would not
visibly change anything.

### Fix: "Show more" threw you back to the top

Every paginated feed links to `?pages=N` and re-renders server-side. Next.js keeps scroll
position by default, but **if the newly rendered page content is not inside the viewport it
scrolls to the top of the first page element** — so pressing "Show more" at the bottom of the
home feed jumped the reader to the top and they had to scroll all the way down again.

Fixed with `scroll={false}`, which the Next.js docs give as the remedy. Rather than adding it
to six call sites (and forgetting the next one), the control now lives in
`components/ShowMoreLink.tsx`, used by the home feed, search results, subscriptions, channel
pages and both Shorts controls.

**Verified in the browser:** scroll to the bottom of the home feed, press Show more, and the
scroll offset is unchanged (`923 → 923`) while the card count goes `12 → 24` and page height
grows `1823 → 3415`. On the Shorts column the browser's scroll anchoring keeps the pressed
control in view and the "N shown so far" count updates in place.

### Fix: the Shorts page showed the same dozen every visit

A user asked to see different shorts on refresh. The Shorts view is deterministic, so a reload
returned the identical first page.

The view now starts at a rotating position, advanced by one page per visit and wrapped, stored in
`UserSettings.shortsRotation` (migration `20261206130000_shorts_rotation`). The rotation is applied
to the **finished pool**, after scoring and paging, so score order inside the window is unchanged and
`buildFeed` stays a pure function. The header says so: "Showing 12 of 62 shorts · refresh for
different ones."

Two approaches were tried and rejected, both worth recording:

1. **Rotating inside the scorer** — no effect in practice. Each page is re-sorted by score after
   selection, so a rotated window still surfaced the same top item.
2. **Rotating the page index** — hit the per-page caps and produced shrinking pages
   (12, 10, 5, 4, 4) as the window moved toward the thin end of the pool.

Also disabled prefetch on the Shorts sidebar link, since the rotation advances per render and a
hover-prefetch would move it without a visit.

**Verified:** four consecutive visits returned four different sets — `#metallica …` → `5
Mind-Blowing Facts About Goats …` → `share your perfect book …` → `Swallowed By A Sperm Whale?! …`,
each 12 of 62.

### Deployment prep

Added a Fly.io deployment path, plus the two hardening items a public URL needs.

- **`Dockerfile`** — multi-stage, Debian slim, runs as a non-root user, migrations
  applied by `docker-entrypoint.sh` on boot. It deliberately runs `next start`
  rather than Next's `output: "standalone"`: the entrypoint needs the Prisma CLI to
  apply migrations, and that CLI pulls in a real dependency tree
  (`@prisma/config` → `effect`, `c12`, …) which a traced standalone image omits —
  it fails with `MODULE_NOT_FOUND` at boot. Shipping production dependencies keeps
  migrations reliable; the image is larger and that costs nothing meaningful on Fly.
- **`fly.toml`** — one 256 MB machine in `iad`, auto-stop on, volume mounted at
  `/data`. The `[[vm]]` and `[[mounts]]` blocks carry comments explaining the cost
  reasoning, including why `--ha=false` matters.
- **`.dockerignore`** excludes `.env`, `node_modules`, `.next` and `prisma/*.db`,
  so local secrets and data never enter the image.
- **Invite-code gate** (`CALMCOVE_INVITE_CODE`): sign-up refuses a wrong code.
  Unset means open sign-up, which is right for local development and wrong for a
  public URL — DEPLOY.md says so.
- **Login rate limiting** (`lib/rate-limit.ts`, `lib/auth-policy.ts`): five failed
  attempts per IP+email per 15 minutes, and twenty per IP. Both are checked,
  because either alone is easy to defeat — per-email alone lets an attacker lock a
  known account out, per-IP alone lets them rotate addresses. Only failures count,
  and a successful sign-in clears the record. Attempt rows are pruned after 24 h.

**Verified locally:** the production build; a runner layout assembled the same way
the Dockerfile assembles it runs `prisma migrate deploy` against a **fresh**
database and then serves `/login` over HTTP 200; the invite gate rejects a wrong
code and accepts the right one; the limiter allows five wrong passwords and blocks
the sixth with "Try again in about 15 minutes"; 88 tests, ESLint and tsc clean.

**Not verified:** Docker is not installed on the development machine, so **the
image has never been built or run**, and **nothing has been deployed to Fly**. The
Dockerfile is reasoned-about rather than tested; the first `fly deploy` is the real
test. Fly's prices and free-plan terms are from their published docs and do change.

### Fix: music dominated the feed

A user asked for significantly fewer music recommendations. Two causes, both real
bugs rather than tuning:

1. **Music was one of only two chart sources.** `CHART_CATEGORY_IDS` was
   `['27', '10', '28']` and the home feed takes the first two — so the YouTube
   **Music** chart was half of the chart-derived candidates. The default is now
   `27,28` (Education, Science & Technology), configurable with
   `CALMCOVE_CHART_CATEGORIES`.
2. **Mutes could not see the category.** `inferTopic` matched title, description and
   tags only. A music video titled just `Despacito` contains no music keyword, so it
   inferred as `general` — meaning a **"music" mute silently let it through**, and
   the per-topic cap never applied to music either. `inferTopic` now falls back to
   `CATEGORY_TOPICS[categoryId]`, which fixes mutes, the per-topic cap and topic
   decay for every category at once. Text still wins over the category, because
   uploaders mislabel constantly.

`tests/rank.regression.test.ts` pins both: a category-10 video with an opaque title
now infers `music`, a `music` mute excludes it, and six such videos are capped to
two per page.

### Fix: slow first load

A user reported the site sometimes taking a long time to load. Two causes, one of
them a real inefficiency in the code.

**Sequential API calls on a cold cache.** Gathering candidates awaited each
subscribed channel one at a time, and `fetchChannelUploads` made **two** round
trips per channel — `channels.list` to discover the uploads playlist, then
`playlistItems.list`. With 8 subscriptions that is up to **16 serial requests to
Google** before the feed can be built. Interest searches and charts were sequential
too. All three now run concurrently via `Promise.all`, and `fetchChannelUploads`
accepts the already-stored `uploadsId` so the `channels.list` trip is skipped
entirely — roughly 16 serial requests become about 3 concurrent ones.

**Auto-stop.** `fly.toml` sets `auto_stop_machines = "stop"`, so the first request
after an idle period pays a machine boot on top of the cold cache. DEPLOY.md now
explains how to keep the machine warm (`auto_stop_machines = false`,
`min_machines_running = 1`) for $2.19/month, still inside the credit.

**Measured locally** on the home feed: **3569 ms** to first byte with the API cache
cleared, versus **676 ms** warm. `scripts/clear-cache.ts` reproduces the cold case.

### Fix: search was impossible on a phone

A user reported being unable to search on their phone. That was a genuine break,
not a polish issue.

Below ~700px the responsive rules hide the masthead search field and show an icon
instead — that part mirrors the reference. But the icon was a `Link` to `/results`
**with no query**, and the results page had **no search input of its own**. So on a
phone the path was: tap search → land on a page saying "Nothing matched" with
nowhere to type. Search was unreachable at any width under 700px.

The results page now renders its own search box, shared by both of its branches
(the empty state and the results state) so they cannot drift apart again. It is
shown at every width, since a search page with no search field is odd on desktop
too. It is a plain `GET` form to `/results`, so it works without JavaScript.

**Verified at 390×844:** the field is visible (286 px), the submit button is
visible, the masthead search is correctly hidden, the form is `GET /results` with
input name `q`, and `/results?q=whale facts` renders 12 results with the field
still present and pre-filled.

### Full-screen Shorts, and a grid layout

The Shorts page was a single vertical column, and tapping a short opened the
ordinary watch page. It is now a responsive **grid** — two per row on a phone
(matching the YouTube app), three at 700px, four at 1100px — and tapping a tile
opens a **full-screen player** at `/shorts/[id]`.

Per the user's decision, the player deliberately is not a YouTube Shorts clone:

- **No autoplay** unless it is enabled in settings. The iframe is requested with
  `autoplay=0` and a large play button is the only way to start.
- **Explicit Previous / Next buttons, no infinite swipe.** There is no wrap
  around: the first item disables "Previous" and the last disables "Next", and the
  footer says the set ends rather than looping.

The `w` query parameter carries the rotation window the viewer came from, so
Previous/Next walk the exact set they were looking at rather than a freshly
rotated one. Closing calls `router.back()`, which restores the grid from Next's
client cache.

Also extracted `lib/youtube-iframe.ts`, so the IFrame API is injected once per
document and shared with the watch-page player, and added `PauseIcon`, `NextIcon`
and `PrevIcon`.

**Verified at 390x844:** overlay covers the viewport; play button and close button
present; `autoplay=0` in the iframe `src`; iframe is 306x544 (9:16) inside the
frame; counter reads "11 / 12"; "Previous" is disabled on the first item;
**grid to player to close returns the same three shorts** (`sameGrid: true`,
landing back on `/shorts`).

One implementation note worth keeping: the IFrame API **replaces** the element it
is handed with its own `<iframe>`. Passing a React-managed node means React later
tries to remove a node that is already gone, so the API is given an inner child
and the outer element stays under React's control.

### Fix: the menu button did nothing on mobile

A user reported that the three dashes in the top-left corner did nothing on their
phone. It was a genuine break, and the cause was simple: the button called
`toggleGuide()`, which flips the **desktop collapse** preference
(`localStorage` → `data-collapsed`). Below 793px the guide is off-canvas and
`data-collapsed` has no visual effect, so the button appeared dead.

The mobile drawer state existed but **nothing ever set it to `true`** — the only
assignment was `setMobileOpen(false)` on a link click. The drawer could close but
never open.

Fixed by making the button viewport-aware: below 793px it opens and closes the
drawer, at wider widths it collapses the guide as before. The viewport is read
through `useSyncExternalStore` with a server snapshot of `false`, matching the
existing guide store so hydration stays consistent.

Also added the dismissals the drawer was missing: a **backdrop** that closes it on
tap, and **Escape**. The drawer was raised to `z-index: 45` (above the masthead at
40 and the bottom nav at 35) with the backdrop just beneath at 44, so the open
drawer is never overlapped.

**Verified at 390x844:** off-screen at rest (`left: -240`), button opens it
(`left: 0`, backdrop present, `aria-expanded="true"`, label "Close navigation"),
and the backdrop closes it again. **At 1440px** the same button still collapses the
guide 240px → 72px with no backdrop, so desktop behaviour is unchanged.

### Multiple accounts on a device, and sign-in by username

Two requests: switch accounts without retyping a password, and sign in with either
an email or a username.

**Sign in by email or username.** `findUserByIdentifier` tries the email
(lowercased), then an exact username, then a lowercased username — `mode:
'insensitive'` is not available on SQLite, so the third attempt covers
capitalisation. The login field is plain text; `type="email"` would refuse a
username. Timing is equalised by always running the hash comparison, using a
correctly-shaped dummy hash when no account matched — it must pass
`verifyPassword`'s `scrypt$salt$hash` format check or that function returns early
and the timing difference it exists to hide comes straight back.

**Account switching.** A second httpOnly cookie holds the session tokens for every
account signed in on this device, newest first, capped at 5. Switching is a form
POST carrying only the **session id**; the server maps that back to the token from
the cookie, so the credential never reaches the DOM. `listDeviceAccounts` prunes
expired and revoked sessions, so signing out elsewhere removes the account from the
switcher.

Signing out of the active account removes just that one and switches to the next,
rather than dumping the viewer at the login screen.

**The trade-off to be aware of:** a device with several accounts holds several
valid credentials in one cookie, so stealing it is worth more than stealing one
session. Both cookies are httpOnly, `secure` in production and SameSite=Lax.

**Verified in the browser:** signing in with the username `demo` (not the email);
the menu listing one active account; `?add=1` adding `tester` so both appear;
switching to `tester` and back to `demo` with no password field involved; and
signing out of the active account leaving the other active and still signed in.

### Browsing all of a channel's videos

A user reported only ever seeing a few videos on a channel page, and asked for
five at a time with a "show more" button. There were two separate causes.

**The anti-rut caps were still applied on the channel's own page.** CalmCove caps
a channel to 2 items per page so one channel cannot dominate a mixed feed. On
`/channel/[id]` the viewer has explicitly asked for that channel, so the cap was
exactly wrong. `withChannelCaps` lifts `perChannelCap`, `perTopicCap` **and**
`newsAllowancePerDay` for the channel scope.

That third one was the real surprise. Every video on TEDx Talks is category 29
("Nonprofits & Activism"), which `SENSITIVE_CATEGORIES` treats as sensitive, so
the news allowance of 2 per day silently capped the page at **two videos per
request** — "show 5 more" produced 2. The allowance exists to stop distressing
content flooding a mixed feed, not to hide a channel the viewer opened. (Worth
noting: this was pre-existing behaviour, not something introduced by the recent
category-topic change — category 29 was already in `SENSITIVE_CATEGORIES`.)

**Only the newest 24 uploads were ever fetched.** `fetchChannelUploads` returns
the first N and stops. Added `fetchChannelUploadsPage`, which walks the uploads
playlist with `nextPageToken`. Fifty videos come back per quota unit, so walking
to a channel's older videos is cheap.

The page shows **5 per request** (`CHANNEL_PAGE_SIZE`), labelled "Show 5 more",
up to 20 pages. It also gathers once (`buildChannelFeedPages`) instead of
re-fetching per page, so paging no longer repeats the API work.

**Verified on TEDx Talks (276,084 videos):** 5 cards on page 1, 10 on page 2, 20
on page 4, 100 on page 20 with the "caught up" state and the button gone. "Show 5
more" keeps the scroll position (291 → 291). Home (12), subscriptions and Shorts
are unchanged.

### Fix: Shorts needed many clicks to escape, and the position was wrong

A user reported having to press the close button **once per short viewed**. Two
bugs were behind it, and the second was the more serious one.

**Every Next pushed a history entry.** Closing called `router.back()`, so with five
shorts viewed there were five entries to unwind. Next/Previous (and the arrow
keys) now use `replace`, so the whole run of shorts occupies a single history
entry: grid → short → (replaced) → short. Closing is one click from any depth.

**The player rebuilt its window from the stored rotation, and that was not
stable.** `/shorts/<id>?w=3` rendered "1 / 12" on one request and "12 / 12" on
another — the candidate pool changes as videos are cached, so a rotation index
into it points somewhere different each time. The visible symptom was a wrong
position counter and a Next button pointing at a video that was no longer in the
window (so the next page showed "1 / 1" with no neighbours at all).

The grid now carries the **exact window in the link** (`?win=id1,id2,...`), so the
player never reconstructs it. Twelve ids in a query string is inelegant, but it is
deterministic, and it made the position counter and both neighbour buttons correct.
A shared or bookmarked link has no window, and falls back to playing the video with
no neighbours rather than a dead end.

**Verified at 390x844:** opening the player adds 1 history entry; three Next clicks
add **0**; the counter steps 2 → 3 → 4 of 12; and one click on the close button
lands back on `/shorts`.

### Subscribe from the Shorts player

A user asked to be able to subscribe to a channel from the Shorts page.

The full-screen player now shows the channel name with a Subscribe button beside
it, matching where the YouTube app puts it. It reuses `toggleSubscriptionAction`,
which revalidates rather than redirecting, so the button flips in place and the
player is not interrupted.

It is deliberately only in the player, not on the grid tiles: a tile is already a
`<Link>`, and nesting a `<button>` inside an anchor is invalid HTML. Putting one on
each tile would mean restructuring the tile so the link covers only the thumbnail,
which adds clutter to a two-column phone grid.

**Verified at 390x844:** opening a short from "Xia mae Toys" shows "Subscribe"
with `aria-pressed="false"`; one click gives "Subscribed" / `true`; a second click
returns to "Subscribe" / `false` — the flip is driven by a server re-render reading
the database, so it also confirms the subscription was actually written.

### Comma-separated bulk entry in Settings

A user asked to be able to add several muted topics, keywords or interests at once.

The interest and mute inputs now accept comma-separated (or newline-separated)
values and add them all in one submission. The parsing lives in
`lib/bulk-input.ts`, kept pure so the fiddly cases are unit-testable:

- commas **and newlines** are separators, so pasting a column works
- entries are trimmed and truncated to the field's limit
- empty entries from stray or trailing commas are dropped
- duplicates within one submission are dropped **case-insensitively**, so
  "politics, Politics" adds one entry rather than two that filter identically
- one submission adds at most 50 entries

`addMuteAction` also compares against the values already stored, case-insensitively.
The unique index is exact-match, so without that check an existing "politics" plus a
new "Politics" would become two rows that filter exactly the same content.

`createMany` is called without `skipDuplicates` — Prisma does not support that option
on SQLite, and the filter above is what removes duplicates anyway.

**Verified in the browser:** "zztest-pottery, zztest-birdwatching, zztest-woodwork"
added all three interests, and "zztest-gambling, ZZTEST-Gambling, zztest-clickbait"
added exactly **two** mutes — the case-variant duplicate was dropped. Test entries
were removed afterwards. 9 new tests, 101 total.

### Fix: unrelated videos on a channel page, and the wrong order

A user reported that `officialnerdcubed`'s channel page showed videos out of order
and included "a random Indian video". Both were real.

**Unrelated videos — a scope filter that only existed on one code path.**
`gatherCandidates` has a demo branch and a live branch, and each carried its own
copy of the scope filter. They drifted: the demo copy filtered a channel page down
to that channel, the live copy did not. Worse, the channel scope also ran the
**category charts** branch, so Education and Science & Technology chart videos were
gathered as candidates and never filtered out — which is where the unrelated video
came from. Invisible in demo mode, only reproducible against the live API.

Fixed on three levels:

1. The charts branch no longer runs for the channel scope at all. Charts are the
   *site's* popular videos; they have no business on one channel's page, and the
   call cost a quota unit for nothing.
2. Both paths now share a single `inScope` helper, so they cannot drift again.
   That duplication is the actual root cause.
3. The channel guard remains inside `inScope` as the correctness backstop.

**Out of order.** `buildFeed` orders by calm score. That is right for a mixed feed
and wrong for a channel page, where paging is chronologically meaningful — score
order made "show 5 more" jump around the timeline. `buildChannelFeedPages` now
collects everything that survives the hard filters and sorts by `publishedAt`
descending, with a stable id tie-break so the order never wobbles between requests.

**Verified against the live API** for `UCKab3hYnOoTZZbEUQBMx-ww` (OfficialNerdCubed):
every rendered video was checked against the channel's real uploads playlist —
**0 unrelated videos** at pages 1, 2, 3, 5, 8 and 15 (75 cards), and the dates came
back strictly newest-first (2026-12-06, 12-05, 12-04, 12-03, 12-02). Home and Shorts
are unchanged.

### Icon-only card actions, and swipe navigation in Shorts

**Card actions.** Five labelled pills under every card ("Felt calming", "Too
stressful", "Not now", "Why this video?", "Save") were a wall of text. They are now
one row of small round icon buttons. Each keeps its `title` and gains an
`aria-label`, so nothing is lost for hover or screen readers.

They were initially still rendering as two stacked rows: `FeedbackBar` and the
why/save row were separate containers. `FeedbackBar`'s wrapper is now
`display: contents`, so its buttons lay out in the caller's row. Verified by
measuring button positions — 5 buttons, **1 distinct row**.

**Shorts swipe.** The Previous/Next buttons are gone. A transparent layer now sits
over the video: **swipe left or right** to move, **tap** to play or pause, with the
arrow keys still working. This is the one thing that genuinely needs the layer —
the YouTube iframe is a separate document, so touches inside it never reach the
page. The trade is that YouTube's own in-iframe controls are unreachable here,
which is how Shorts behaves anyway. There is no wrap: the set still ends.

Verified: 1/12 → swipe left → 2/12 → swipe left → 3/12 → swipe right → 2/12.

### Sweep of `lib/feed.ts` for demo/live divergence

A subagent audited the file for the bug class behind two earlier production-only
defects (duplicated logic drifting between the demo and live branches). It found
**no remaining filter drift** — the shared `inScope` helper genuinely unified that,
and both branches pass equivalent arguments. It found two real defects, both now
fixed:

1. **The "nothing gathered" early return sat above the cached-Shorts pool.** When
   every API source failed — quota exhausted, network down — the live branch
   returned before reaching its own local-cache fallback, so `/shorts` showed its
   empty state while the database held hundreds of known shorts. Demo mode never
   had the hole because fixtures were always available. The local pool is now
   gathered first and the early return is gone.
2. **That pool had no `isFixture: false` filter.** Fixtures share the video table,
   so a database that once ran without an API key leaked "Me at the zoo" and
   "Keyboard Cat!" into production as ordinary shorts.

**Verified:** with `YOUTUBE_QUOTA_DAILY=1` and a cold API cache, `/shorts` serves
**12 of 74 cached shorts** instead of the empty state.

Reported but **not** changed, because it looks like deliberate policy rather than
drift: `MAX_SUBSCRIPTION_CHANNELS = 8` is applied only in the live branch, so a user
with more than 8 subscriptions never sees uploads from the older ones — a quota
trade-off, but an asymmetry worth confirming. The audit also noted `buildChannelFeed`
now has **no callers** anywhere in the repo, and that `runFeedPages` does not lift
the channel caps the way `runFeed` and `buildChannelFeedPages` do (unreachable today,
a trap if reused).

### Channel avatars were stored as video thumbnails

A user asked whether showing real channel icons instead of initials would cost more
YouTube quota. The answer is **no** — but checking turned up a real data bug.

**No extra quota.** A channel's avatar arrives inside the `channels.list` response
we already fetch (`part=snippet` includes `thumbnails`), and `channels.list` costs
**1 unit per 50 channels** regardless of which parts are requested. We already call
it for the subscriber counts behind the authority signal, cached 24 hours. The
image bytes then come from Google's CDN (`yt3.ggpht.com`) as a plain browser image
load — not an API request, so no Data API quota, and no Fly bandwidth either, exactly
like the video thumbnails already on every card.

**But the stored values were wrong.** 280 of 289 channels had a `thumbnailUrl`, and
every one sampled was `i.ytimg.com/vi/...` — a *video* frame, not an avatar. Two
causes:

1. `normalizeYtVideo` read `snippet.thumbnails.default.url` from a `videos.list`
   response and labelled it `channelThumbnailUrl`. `videos.list` returns video
   thumbnails; it never returns the channel's avatar. That is a `channels.list`-only
   field.
2. `ensureChannelStats`'s update block did not include `thumbnailUrl`, so the real
   avatar was written once when the channel row was created and then overwritten by
   `upsertVideos` on the next video cache — permanently, since nothing ever wrote it
   back.

Fixed both: the video path now sets `channelThumbnailUrl: null`, and the stats
update writes `thumbnailUrl` from `channels.list`. `scripts/refresh-channel-avatars.ts`
repaired the rows already written — **284 channels now hold real avatars, 0 video
frames**. (It calls the API directly rather than importing `lib/youtube/client.ts`,
which is `server-only` and cannot load in a plain Node script.)

The UI still shows initials. Real avatars are now a one-line change, but that is a
design call rather than a quota one: initials are arguably calmer, and a grid of
faces is more visual noise than a calm-first feed wants.

### Real channel avatars

Added at the user's request. Cards, the watch page channel row and channel pages now
show the channel's real avatar instead of initials, falling back to initials when
there is no URL or the image fails.

**No extra quota.** The URL comes from `channels.list`, which we already call for the
subscriber counts behind the authority signal — 1 unit per 50 channels, cached 24
hours, and the `part=snippet` response includes `thumbnails`. The bytes load from
YouTube's CDN, so they are a browser request, not an API call.

`components/ChannelAvatar.tsx` is a client component for exactly one reason: it needs
`onError` to fall back to initials. The URLs are stable CDN links, but a broken-image
glyph inside a 32px circle reads as a bug rather than a missing picture.

The avatar is threaded through `RankableVideo` → `CardData` → the components as
display-only data. It is never used for scoring, and `toRankable` carries it
alongside the existing channel stats.

**Verified:** the home feed renders **12 avatars, all from `yt3.ggpht.com`, all
loaded**, at 32x32; the watch page and channel pages likewise (1 and 5 avatars).
Zero initials fallbacks, which is expected now that all 284 stored avatars are real.

### Full-screen Shorts, no repeat videos, 16 channels

Three requests.

**Shorts genuinely fill the screen.** The player was already a fixed overlay, but
the bar and footer were laid out *around* the video, reserving about 300px — so the
frame came out 306x544 on a 390x844 phone, which is the "tiny version". The chrome
is now absolutely positioned over the video with a gradient scrim, and the frame
fills the viewport: **390x844, up from 306x544**. The frame is capped at
`100dvh * 9 / 16` so a wide desktop does not pillarbox pointlessly.

**Watched videos no longer come back.** They were only *penalised* (a 0.7 relevance
reduction), so a watched video kept resurfacing lower down the feed — which is
exactly the repetition being complained about. They are now excluded outright from
home, subscriptions and Shorts. Search and channel pages still show everything,
because those are deliberate lookups. The window is the 120 most recent watches
(bounded upstream in `buildUserContext`), so a video is rediscoverable rather than
gone forever.

Both `inScope` call sites pass the watched set, so the demo branch and the live
branch behave identically — the failure mode behind two earlier production-only bugs.

**`MAX_SUBSCRIPTION_CHANNELS` raised 8 → 16.** Costs one `playlistItems` unit per
extra channel per feed build (cached 1 hour).

**Verified:** the frame measures 390x844 and fills both axes at phone width, with
close, counter, subscribe and the swipe hint all present; and with 33 videos in watch
history, **0 already-watched videos appear** on home (12 shown), Shorts (12) or
subscriptions (4).

**Known and left alone:** the video title and channel name appear twice — once from
YouTube's own embed overlay, once in our footer. That overlay is inside the iframe
and `showinfo` was deprecated by YouTube, so it is not removable through the API. It
fades once playback starts.

## Known problems and limitations

- **Demo-mode ranking spread is modest.** The fixture catalogue uses real public video IDs
  with their real titles, which are mostly music/animation/history. CalmCove therefore shows
  mild score variation in demo mode; the aggressive down-ranking of outrage and clickbait is
  demonstrated by `tests/rank.test.ts` and by live API mode.
- **Quality is a proxy, not a verdict.** Subscriber count, views and likes measure reach and
  approval; they cannot tell a well-made video from a popular shallow one. A sensational
  channel with real engagement still scores well.
- **No email verification or password reset.** An account is an email, a username
  and a password. Losing the password means creating another account.
- **Small genuine channels are disadvantaged.** A new or niche creator with 500 subscribers
  scores `authority` around 0.36 even if the video is excellent. The educational-name bonus
  softens this for known institutions only.
- **Fixture metadata is authored locally** (topics/tags) and the real titles may drift.
  Fixture rows are flagged `isFixture` and the UI shows a demo banner.
- **Reference spec gaps**: the signed-out reference home feed renders no videos at all, and
  subscriptions/history/notifications are behind sign-in. Those states are recorded as
  OBSERVED-unavailable in `docs/reference-spec.md`; the corresponding CalmCove layouts follow
  the measured grid and the reference's signed-out gating screens.
- **Some reference behaviours are deliberately not reproduced**: Shorts' swipe gestures,
  channel-level community/Discussion tabs, live chat, and the miniplayer are out of scope
  (see `docs/reference-spec.md` → differences).
- **Out of scope by instruction**: direct messaging and video uploading.
- **The calm lexicon is English-only, observed on live data.** The Education chart
  (`videoCategoryId=27`) returned a Hindi news video whose title contains no English
  outrage/fear terms, so it received no language penalty and only the mild category
  treatment. This is exactly the limitation described in `docs/ranking-spec.md` §8:
  non-English metadata falls through to a neutral calm score. Adding per-language lexicons
  would fix it and is not implemented.
- **Uploader-declared categories are unreliable.** The same chart result shows that relying
  on `categoryId` for sensitivity is weak, which is why the ranker also infers a topic from
  the text and prefers the larger of the two penalties.
- **Comments remain unexercised end to end.** They are off by default; turning them on makes
  a real `commentThreads.list` call, which was not run with the live key.
- The optional toxicity and LLM classifiers exist in the scoring contract but are disabled
  by default and are not covered end-to-end.
- **Only three languages are supported.** English, Hindi and Marathi have lexicons; other
  languages still fall through to a neutral calm score. Adding one means adding a lexicon
  file — `lib/rank/lexicon.devanagari.ts` is the template.
- **Hinglish is not handled.** Hindi written in Latin script ("khatarnak", "bardabad") is
  not matched, because the Latin lists are English-only.
- **`guessLanguage` misclassifies short or code-mixed text.** This only affects the small
  relevance boost, never a penalty, but the language shown in the "Why this video?" panel
  can be wrong for a mixed title.
- `next dev` prints a cross-origin note for `/_next/hmr` unless `allowedDevOrigins` includes
  the host; that is already configured, so restart the dev server if you see it.
