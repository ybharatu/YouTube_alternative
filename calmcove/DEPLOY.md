# Deploying CalmCove to Fly.io

This is the deployment path I'd recommend for a private family instance: a single
small machine with a persistent disk, which is exactly what this app needs.

**Expected cost: about $2.35/month** against Fly's $5 monthly Free-plan credit.

| Item | Cost |
| --- | --- |
| One `shared-cpu-1x` 256 MB machine, always on (`iad`) | $2.19/mo |
| 1 GB volume | $0.15/mo |
| Volume snapshots (first 10 GB/month free) | $0.00 |
| Outbound data (thumbnails and video come from YouTube, not us) | ~$0.01 |
| Shared IPv4, TLS certificate (first 10 are free) | $0.00 |

Two things drive that number, and both are easy to get wrong:

- **Run one machine, not two.** `fly deploy` creates **two** machines for high
  availability by default. Two would be ~$4.53/month — uncomfortably close to the
  ceiling. Always pass `--ha=false`. You only need one anyway, because SQLite is
  single-writer and a Fly volume attaches to a single machine.
- **Do not create Managed Postgres.** It is offered on the Free plan at $4/month,
  which would eat 80% of your credit. This app uses SQLite on the volume.

> **The overage cliff.** If a month's usage exceeds $5, your organization moves to
> Pay As You Go automatically and **the whole month is billed at standard rates
> from the first cent**, not just the overage. Set a spend alert (below).

---

## 1. Prerequisites

- A Fly.io account with a **credit card added** — that is what unlocks the $5/month
  credit. Without a card you get a one-time $1 that expires in 7 days.
- [`flyctl`](https://fly.io/docs/flyctl/install/) installed and `fly auth login` done.
- Your **YouTube Data API v3 key** (see the main README). Without it the app still
  runs in demo mode on a fixture catalogue and says so.

## 2. One-time setup

From the `calmcove` directory:

```bash
# 1. Pick a globally unique app name, then edit `app = "..."` in fly.toml.
fly apps create calmcove-yourname

# 2. Create the volume the database lives on. One gigabyte is plenty; the
#    database is a few megabytes. Match the region to primary_region in fly.toml.
fly volumes create calmcove_data --region iad --size 1
```

Now set the secrets. **`DATABASE_URL` must point inside `/data`**, which is where
the volume is mounted — if you point it anywhere else, every deploy wipes your
data:

```bash
fly secrets set \
  DATABASE_URL="file:/data/calmcove.db" \
  YOUTUBE_API_KEY="your-key-here" \
  CALMCOVE_INVITE_CODE="pick-a-long-random-phrase"
```

About `CALMCOVE_INVITE_CODE`:

- **Set it.** It gates sign-up. Without it, anyone who has the URL can create an
  account and spend your YouTube API quota.
- Existing users sign in normally; only new sign-ups need the code.
- There is no email verification and no password reset. Treat it like a shared
  household password and share it with family over something private.

## 3. Deploy

```bash
fly deploy --ha=false
```

`--ha=false` is what keeps you at one machine. The entrypoint applies database
migrations on boot, so there is no separate migration step.

Then:

```bash
fly apps open          # opens https://<your-app>.fly.dev
fly status             # confirm exactly ONE machine is running
```

If `fly status` shows two machines, you deployed without `--ha=false`. Scale down
with `fly scale count 1`.

## 4. Create your account

Open the URL, choose **Create one**, and enter the invite code. Sign in, then
optionally change the settings. The app starts in **live mode** if the API key is
set, or **demo mode** if it is not — the feed shows a banner either way.

## 5. Everyday commands

```bash
fly logs                     # live logs
fly status                   # machine and health
fly ssh console              # a shell inside the machine
fly apps restart calmcove    # restart
fly machine stop             # stop (volume keeps billing ~$0.15/mo)
fly machine start            # start again
```

## 6. Backups

Your entire application state — accounts, subscriptions, saves, history, likes,
playlists, settings, notifications — is one SQLite file at `/data/calmcove.db`.
Backing it up is a file copy:

```bash
fly ssh sftp get /data/calmcove.db ./calmcove-backup-$(date +%F).db
```

If your `flyctl` version does not have `sftp get`, use `fly ssh sftp shell` and
run `get /data/calmcove.db ./backup.db` at its prompt.

Fly also keeps **automatic daily volume snapshots** with 5-day retention by
default; `fly volumes snapshots list <volume-id>` shows them. Note snapshots are
for the whole volume, so the file copy above is easier for a single database.

**To restore**, stop the machine first so nothing is writing:

```bash
fly machine stop
fly ssh console            # may need `fly machine start` if you stopped it
```

The simplest reliable restore is to upload the file while stopped:

```bash
fly ssh sftp put ./calmcove-backup-2026-12-06.db /data/calmcove.db
fly machine start
```

## 7. Updating

**`git push` does not deploy.** Fly has no automatic link to your repository —
pushing to GitHub only updates the source. To ship a change:

```bash
git push                       # or just commit locally
fly deploy --ha=false          # this is what actually deploys
```

Migrations run automatically on boot, and the volume (your data) is untouched by
a deploy.

To make pushes deploy automatically, add a GitHub Actions workflow that runs
`flyctl deploy --ha=false` on push to `main`, with a `FLY_API_TOKEN` secret from
`fly tokens create deploy`.

**What needs a deploy, and what does not:**

| Change | Deploy needed? |
| --- | --- |
| Settings in the app — strictness, interests, muted topics, language | **No.** These are database rows; they take effect immediately. |
| Subscribing, liking, saving, feedback | **No.** Same. |
| Code, styling, ranking rules, new pages | Yes — `fly deploy --ha=false` |
| Environment variables | No deploy, but `fly secrets set` restarts the machine |
| `fly.toml` (machine size, regions) | Only when the value changes, e.g. `fly scale vm` |

## 8. Controlling cost

**Set a spend alert.** In the Fly dashboard: **Billing → Spend alerts**. It emails
you at 90% and 100% of an amount you choose. It *warns only* — it does not cap or
stop anything, so it is not a substitute for watching the number.

Check the **Billing** page for the current month's usage.

If you want to spend less than $2.19:

- **Auto-stop is already on** in `fly.toml` (`auto_stop_machines = "stop"`). The
  machine sleeps when idle and wakes on the next request with a 1–3 second delay.
  Fly's docs caution against *depending* on this for budgeting, but for a family
  app it works well.
- **Do not allocate a dedicated IPv4** ($2/month). The shared IPv4 and the
  `*.fly.dev` hostname are free.
- **Keep the volume at 1 GB.** It bills whether the machine runs or not.

## 9. Troubleshooting

**Sign-in appears to do nothing / you stay on the login page.**
The session cookie is `secure` in production, so it is only sent over HTTPS. Make
sure you are on `https://…fly.dev` and that `force_https = true` is in `fly.toml`.

**`fly deploy` created two machines.**
Redeploy with `--ha=false`, or run `fly scale count 1`.

**The app starts but every page errors with "no such table".**
Migrations did not run. Check `fly logs` for the `[entrypoint]` lines. The usual
cause is `DATABASE_URL` not pointing at `/data`, or the volume not being attached
(`fly volumes list`, and confirm the `[[mounts]]` block).

**Data disappeared after a deploy.**
`DATABASE_URL` is pointing somewhere outside `/data`. Only `/data` survives a
deploy. Set it again with `fly secrets set` and redeploy.

**The first visit after a quiet spell is slow.**
That is the auto-stop setting in `fly.toml`: the machine sleeps when idle and has
to boot on the next request. To keep it warm, set

```toml
auto_stop_machines = false
min_machines_running = 1
```

and redeploy. That is $2.19/month running continuously, which is already inside
the $5 credit. Fly also supports `auto_stop_machines = "suspend"`, which resumes
faster than a full stop — check the current docs before relying on it.

**Every page is dynamic, so a cold cache is slower than a warm one.**
Measured locally: **3.6 s** to first byte with an empty API cache versus **0.7 s**
warm. The caches expire on their own schedule (uploads 1 h, charts 6 h, searches
12 h), so the first request after those windows does the most work.

**Out-of-memory restarts.**
The app measured ~84 MB RSS under real load, so this is unlikely at 256 MB. If it
happens, raise it to 512 MB ($3.69/month) with `fly scale vm shared-cpu-1x --memory 512`.

**"Too many failed attempts" and you cannot sign in.**
That is the login rate limiter: 5 failed attempts per email from one address per
15 minutes, and 20 per address. Wait 15 minutes. To clear it immediately:

```bash
fly ssh console -C "node -e \"const{PrismaClient}=require('@prisma/client');const p=new PrismaClient();p.authAttempt.deleteMany().then(r=>{console.log('cleared',r.count);return p.\$disconnect()})\""
```

**The YouTube quota is exhausted.**
The banner says so. Searches cost 100 units each and are cached for 12 hours;
uploads and charts cost 1. The daily budget is `YOUTUBE_QUOTA_DAILY` (10,000).
Family use shares one cache, so this is unlikely.

## 10. What is and is not verified

Honest accounting, so you know where to expect friction.

**Verified locally:**

- The production build succeeds and the app runs from a layout assembled the same
  way the Dockerfile assembles it (`.next`, `public`, `prisma`, `node_modules`).
- `prisma migrate deploy` applies all migrations to a fresh SQLite file from that
  layout, which is what the container entrypoint does.
- 80 automated tests, ESLint and `tsc --noEmit` are clean.
- The invite gate rejects a wrong code and accepts the right one.
- The login limiter blocks after 5 failed attempts and lets a correct password
  through again once the window passes.
- Memory: ~84 MB RSS under real page loads.

**Not verified — expect to fix something here:**

- **The Docker image has never been built or run.** Docker is not installed on the
  machine this was developed on, so the Dockerfile is reasoned-about but untested.
  First `fly deploy` is the real test.
- **Nothing has been deployed to Fly.** Commands in this file are from Fly's
  documentation, not from a run against your account.
- **Prices and free-plan terms are from Fly's published docs at the time of
  writing** and do change. Confirm the machine price and the $5 credit in your
  dashboard before relying on the cost estimate.
