/**
 * Deterministic seed.
 *
 * Creates two independent local accounts so account isolation can be tested, and
 * loads the demo fixture catalogue so every page has something to render even
 * without a YouTube API key.
 *
 *   npm run db:seed
 */
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../lib/password';
import { FIXTURE_CHANNELS, fixtureVideos } from '../lib/youtube/fixtures';

const prisma = new PrismaClient();

const DEMO_PASSWORD = 'calmcove-demo-2026';
const NOW = new Date();

async function upsertCatalogue() {
  for (const channel of FIXTURE_CHANNELS) {
    await prisma.youTubeChannel.upsert({
      where: { youtubeId: channel.youtubeId },
      create: { ...channel },
      update: { title: channel.title, topic: channel.topic },
    });
  }

  for (const v of fixtureVideos(NOW)) {
    const channel = await prisma.youTubeChannel.findUnique({ where: { youtubeId: v.channelYoutubeId } });
    const data = {
      title: v.title,
      description: v.description,
      publishedAt: v.publishedAt,
      durationSeconds: v.durationSeconds,
      viewCount: v.viewCount === null ? null : BigInt(Math.round(v.viewCount)),
      likeCount: v.likeCount,
      commentCount: v.commentCount,
      thumbnailUrl: v.thumbnailUrl,
      categoryId: v.categoryId,
      categoryName: v.categoryName,
      tags: JSON.stringify(v.tags),
      defaultLanguage: v.defaultLanguage,
      hasCaptions: v.hasCaptions,
      topic: v.topic,
      isFixture: true,
      channelId: channel?.id ?? null,
    };
    await prisma.video.upsert({
      where: { youtubeId: v.youtubeId },
      create: { youtubeId: v.youtubeId, ...data },
      update: data,
    });
  }
}

async function upsertUser(opts: {
  email: string;
  username: string;
  interests: string[];
  subscribeTo: string[];
}) {
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const user = await prisma.user.upsert({
    where: { email: opts.email },
    create: { email: opts.email, username: opts.username, passwordHash },
    update: { username: opts.username },
  });

  await prisma.userSettings.upsert({
    where: { userId: user.id },
    create: { userId: user.id },
    update: {},
  });

  for (const topic of opts.interests) {
    await prisma.interest.upsert({
      where: { userId_topic: { userId: user.id, topic } },
      create: { userId: user.id, topic, weight: 1 },
      update: {},
    });
  }

  for (const channelYoutubeId of opts.subscribeTo) {
    const channel = await prisma.youTubeChannel.findUnique({ where: { youtubeId: channelYoutubeId } });
    if (!channel) continue;
    await prisma.subscription.upsert({
      where: { userId_channelId: { userId: user.id, channelId: channel.id } },
      create: { userId: user.id, channelId: channel.id },
      update: {},
    });
  }

  return user;
}

async function main() {
  console.log('Seeding CalmCove…');
  await upsertCatalogue();

  // Account A — the hand-off demo account.
  const demo = await upsertUser({
    email: 'demo@calmcove.app',
    username: 'demo',
    interests: ['nature', 'learning', 'music'],
    subscribeTo: FIXTURE_CHANNELS.slice(0, 3).map((c) => c.youtubeId),
  });

  // Account B — a deliberately different account, used to prove isolation.
  await upsertUser({
    email: 'tester@calmcove.app',
    username: 'tester',
    interests: ['technology'],
    subscribeTo: [],
  });

  // Give the demo account a little library state so every page has content.
  const videos = await prisma.video.findMany({ where: { isFixture: true }, take: 6 });
  for (const [i, video] of videos.entries()) {
    await prisma.watchEvent.upsert({
      where: { id: `seed-watch-${i}` },
      create: {
        id: `seed-watch-${i}`,
        userId: demo.id,
        videoId: video.id,
        watchedAt: new Date(NOW.getTime() - i * 3 * 3600_000),
        source: i % 2 === 0 ? 'feed' : 'search',
      },
      update: {},
    });
  }
  if (videos[0]) {
    await prisma.like.upsert({
      where: { userId_videoId: { userId: demo.id, videoId: videos[0].id } },
      create: { userId: demo.id, videoId: videos[0].id },
      update: {},
    });
    await prisma.watchLaterItem.upsert({
      where: { userId_videoId: { userId: demo.id, videoId: videos[1]?.id ?? videos[0].id } },
      create: { userId: demo.id, videoId: videos[1]?.id ?? videos[0].id },
      update: {},
    });
  }
  const playlist = await prisma.playlist.findFirst({ where: { userId: demo.id, name: 'Evening wind-down' } });
  const created = playlist ?? await prisma.playlist.create({
    data: { userId: demo.id, name: 'Evening wind-down', description: 'Slow, quiet videos for the end of the day.' },
  });
  for (const [i, video] of videos.slice(0, 3).entries()) {
    await prisma.playlistItem.upsert({
      where: { playlistId_videoId: { playlistId: created.id, videoId: video.id } },
      create: { playlistId: created.id, videoId: video.id, position: i },
      update: {},
    });
  }

  console.log(`Seeded ${FIXTURE_CHANNELS.length} channels and ${videos.length}+ videos.`);
  console.log('Accounts:');
  console.log(`  demo@calmcove.app   / ${DEMO_PASSWORD}`);
  console.log(`  tester@calmcove.app / ${DEMO_PASSWORD}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
