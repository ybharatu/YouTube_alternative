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

## Known problems and limitations

- **Demo-mode ranking spread is modest.** The fixture catalogue uses real public video IDs
  with their real titles, which are mostly music/animation/history. CalmCove therefore shows
  mild score variation in demo mode; the aggressive down-ranking of outrage and clickbait is
  demonstrated by `tests/rank.test.ts` and by live API mode.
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
- The optional toxicity and LLM classifiers exist in the scoring contract but are disabled
  by default and are not covered end-to-end.
- `next dev` prints a cross-origin note for `/_next/hmr` unless `allowedDevOrigins` includes
  the host; that is already configured, so restart the dev server if you see it.
