/**
 * Direct YouTube Data API v3 smoke test, independent of the app.
 *
 * Reads YOUTUBE_API_KEY from the environment (run with `node --env-file=.env`)
 * and never prints the key or a request URL.
 *
 *   node --env-file=.env scripts/api-smoke.mjs
 */
const API = (process.env.YOUTUBE_API_BASE_URL?.trim() || 'https://www.googleapis.com/youtube/v3').replace(/\/+$/, '');
const KEY = process.env.YOUTUBE_API_KEY?.trim();

if (!KEY) {
  console.error('YOUTUBE_API_KEY is not set. Run with: node --env-file=.env scripts/api-smoke.mjs');
  process.exit(1);
}

let units = 0; // documented unit costs

async function call(label, path, params, cost) {
  const url = new URL(`${API}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  url.searchParams.set('key', KEY);

  const started = Date.now();
  let res;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  } catch (err) {
    console.log(`FAIL  ${label} — network error: ${err.message}`);
    return null;
  }
  const ms = Date.now() - started;
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = null; }

  units += cost;

  if (!res.ok || json?.error) {
    const reason = json?.error?.errors?.[0]?.reason ?? '(no reason)';
    const message = json?.error?.message ?? `HTTP ${res.status}`;
    console.log(`FAIL  ${label} — HTTP ${res.status}, reason=${reason}`);
    console.log(`      ${String(message).slice(0, 300)}`);
    return null;
  }

  const n = json.items?.length ?? 0;
  console.log(`ok    ${label} — ${n} item(s), ${ms} ms, ${cost} unit(s)`);
  return json;
}

console.log(`Testing ${API} (key length ${KEY.length}, not printed)\n`);

// 1. videos.list — cheapest and the core of the app's metadata path.
const videos = await call('videos.list (2 known ids)', 'videos', {
  part: 'snippet,contentDetails,statistics',
  id: 'dQw4w9WgXcQ,jNQXAC9IVRw',
  maxResults: 50,
}, 1);
if (videos) {
  for (const v of videos.items) {
    console.log(`        • ${v.id} — "${String(v.snippet?.title).slice(0, 60)}" / ${v.snippet?.channelTitle} / ${v.contentDetails?.duration}`);
  }
}

// 2. channels.list with contentDetails — needed for uploads playlists.
const channels = await call('channels.list (uploads playlist)', 'channels', {
  part: 'snippet,contentDetails',
  id: videos?.items?.[0]?.snippet?.channelId ?? 'UCuAXFkgsw1L7xaCfnd5JJOw',
}, 1);
if (channels) {
  for (const c of channels.items) {
    console.log(`        • ${c.snippet?.title} uploads=${c.contentDetails?.relatedPlaylists?.uploads}`);
  }
}

// 3. playlistItems.list — how CalmCove avoids paying for searches.
const uploads = channels?.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
if (uploads) {
  const items = await call('playlistItems.list (recent uploads)', 'playlistItems', {
    part: 'contentDetails', playlistId: uploads, maxResults: 3,
  }, 1);
  for (const i of items?.items ?? []) console.log(`        • ${i.contentDetails?.videoId}`);
}

// 4. videos.list?chart=mostPopular — the exploration source.
const chart = await call('videos.list?chart=mostPopular (Education)', 'videos', {
  part: 'snippet', chart: 'mostPopular', videoCategoryId: '27', regionCode: 'US', maxResults: 3,
}, 1);
for (const v of chart?.items ?? []) console.log(`        • ${v.id} — "${String(v.snippet?.title).slice(0, 50)}"`);

// 5. videoCategories.list — display names.
const cats = await call('videoCategories.list (US)', 'videoCategories', {
  part: 'snippet', regionCode: 'US',
}, 1);
if (cats) console.log(`        • ${cats.items?.length} categories, first = "${cats.items?.[0]?.snippet?.title}"`);

// 6. search.list — the expensive one (100 units). Run once, deliberately.
const search = await call('search.list (deliberate, 100 units)', 'search', {
  part: 'snippet', q: 'calm nature documentary', type: 'video', maxResults: 3, safeSearch: 'moderate',
}, 100);
for (const v of search?.items ?? []) console.log(`        • ${v.id?.videoId} — "${String(v.snippet?.title).slice(0, 55)}"`);

console.log(`\nTotal spent by this smoke test: ${units} units.`);
