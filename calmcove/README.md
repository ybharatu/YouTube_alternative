# CalmCove

A calm-first video app. It reproduces the layout and interaction patterns of a
mainstream video site with its own branding, plays **real** videos through YouTube's
official embedded player, and ranks them with its own algorithm designed to reduce
outrage, clickbait and filter-bubble repetition.

CalmCove is a **heuristic filter, not mental-health treatment**, and makes no clinical
claims. It collects no analytics and sends nothing anywhere except the YouTube Data API.

## Quick start

```bash
npm install            # also runs `prisma generate`
cp .env.example .env   # optionally add a YouTube API key (see below)
npm run db:migrate     # create dev.db and apply migrations
npm run db:seed        # demo accounts + the fixture catalogue
npm run dev            # http://localhost:3000
```

Then sign in with one of the seeded accounts:

| Account | Password |
| --- | --- |
| `demo@calmcove.app` | `calmcove-demo-2026` |
| `tester@calmcove.app` | `calmcove-demo-2026` |

`tester` exists to demonstrate that accounts are isolated: different subscriptions,
history, likes and settings, with no leakage between them.

## Adding a YouTube API key

CalmCove runs with **no key at all** — it falls back to a small fixture catalogue of real
public video IDs and shows a "demo mode" banner. To use live data:

1. Create a project in the [Google Cloud Console](https://console.cloud.google.com/) and
   enable **YouTube Data API v3**.
2. Create an API key under *Credentials*.
3. Put it in `.env`:

   ```
   YOUTUBE_API_KEY="your-key-here"
   ```

4. Restart the dev server.

The key is read server-side only and is never sent to the browser. `.env` is git-ignored;
`.env.example` documents every variable.

Optional variables: `YOUTUBE_QUOTA_DAILY` (default `10000`, the Google default) and
`YOUTUBE_API_BASE_URL` (only used to test failure modes).

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm test` | Ranking tests (21) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Seed demo accounts and the fixture catalogue |
| `npx tsx scripts/inspect-db.ts` | Read-only database inspector |

## Deploying

See [DEPLOY.md](DEPLOY.md) for a Fly.io walkthrough: one small machine with a
persistent volume, about **$2.35/month** against Fly's $5 monthly Free-plan
credit. It covers the one-machine rule (`fly deploy --ha=false`), the secrets to
set, backups, and the failure modes to expect.

Two things to know before you put this on a public URL:

- Set `CALMCOVE_INVITE_CODE` or **anyone with the link can create an account** and
  spend your YouTube API quota.
- The session cookie is `secure` in production, so the app must be served over
  HTTPS. Every host that terminates TLS handles this; a bare IP will not.

## Documentation

- [`docs/reference-spec.md`](docs/reference-spec.md) — what was observed in the reference UI, with measurements, screenshots and an explicit list of what could not be observed.
- [`docs/ranking-spec.md`](docs/ranking-spec.md) — the ranking contract: the formula, every component, the anti-rut rules, determinism, and how feedback changes future ranking.
- [`docs/progress.md`](docs/progress.md) — build status, verification results, implementation decisions and known limitations.
- [`DEPLOY.md`](DEPLOY.md) — hosting on Fly.io, with cost expectations and backups.

## How it is put together

```
app/(app)/          the app shell + pages (home, watch, search, channel, feeds, settings)
app/(auth)/         login and signup
components/         UI (AppShell, VideoCard, Player, FeedbackBar, WhyPanel, …)
lib/rank/           the pure, deterministic, tested ranking engine
lib/feed.ts         candidate gathering per feed scope
lib/youtube/        Data API v3 client, quota ledger, caching, fixtures
lib/actions.ts      every server-side mutation (ownership-checked)
prisma/schema.prisma  users, sessions, library, feedback, API cache, quota ledger
tests/              ranking tests
```

## YouTube API compliance

- Only documented **YouTube Data API v3** endpoints are used. Nothing is scraped and no
  video or audio streams are downloaded, proxied or re-hosted.
- Playback is **only** through the official IFrame embedded player.
- API quota is budgeted in a local ledger charged before each request; `search.list`
  (100 units) is capped and cached, while uploads playlists and category charts (1 unit)
  are preferred. Exhaustion produces a visible banner.
- Cached responses use short expiries (1–24 h, 7 d for category names) and are purged when
  stale, well inside the API Terms' storage limits.
- The app never reads your real YouTube subscriptions, history or feed — the API cannot
  provide them. Subscriptions, history, likes, saves, playlists and preferences are all
  local rows.

## License

The application code in this directory is part of the surrounding repository. Third-party
packages retain their own licences.
