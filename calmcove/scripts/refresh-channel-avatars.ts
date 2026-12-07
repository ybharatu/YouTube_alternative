/**
 * Repairs channel avatar URLs in the local database.
 *
 * A bug had `normalizeYtVideo` read the *video's* thumbnail and store it as the
 * channel's picture, which `upsertVideos` then wrote over the real avatar. Both
 * halves are fixed in `lib/youtube/ingest.ts`; this script repairs rows written
 * before the fix, using `channels.list`, which is the only correct source.
 *
 * Calls the API directly rather than importing `lib/youtube/client.ts`, because
 * that module is `server-only` and cannot load in a plain Node script.
 *
 * Run with: node --env-file=.env node_modules/.bin/tsx scripts/refresh-channel-avatars.ts
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const key = process.env.YOUTUBE_API_KEY;
if (!key) {
  console.error('YOUTUBE_API_KEY is not set — nothing to do.');
  process.exit(1);
}

interface ChannelItem {
  id: string;
  snippet?: { thumbnails?: { default?: { url?: string } } };
}

async function main() {
  const channels = await prisma.youTubeChannel.findMany({ select: { youtubeId: true } });
  console.log('channels to check:', channels.length);

  let fixed = 0;
  // 50 ids per request, and `channels.list` costs 1 unit per request.
  for (let i = 0; i < channels.length; i += 50) {
    const batch = channels.slice(i, i + 50).map((c) => c.youtubeId);
    const url = `https://www.googleapis.com/youtube/v3/channels?part=snippet&maxResults=50&id=${batch.join(',')}&key=${key}`;
    const res = await fetch(url);
    if (!res.ok) {
      console.error('batch failed:', res.status, await res.text().then((t) => t.slice(0, 120)));
      continue;
    }
    const body = (await res.json()) as { items?: ChannelItem[] };
    for (const item of body.items ?? []) {
      const avatar = item.snippet?.thumbnails?.default?.url;
      if (!avatar) continue;
      await prisma.youTubeChannel.update({ where: { youtubeId: item.id }, data: { thumbnailUrl: avatar } });
      fixed += 1;
    }
  }

  const all = await prisma.youTubeChannel.findMany({
    where: { thumbnailUrl: { not: null } },
    select: { thumbnailUrl: true },
  });
  const stillVideo = all.filter((c) => c.thumbnailUrl!.includes('/vi/')).length;
  console.log('refreshed:', fixed);
  console.log('real avatars:', all.length - stillVideo, '| still video frames:', stillVideo);
}

main().finally(() => prisma.$disconnect());
