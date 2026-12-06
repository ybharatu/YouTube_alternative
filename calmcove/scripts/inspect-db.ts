/**
 * Small read-only database inspector used during verification.
 *   npx tsx scripts/inspect-db.ts
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const rows = await prisma.userSettings.findMany({ include: { user: { select: { email: true } } } });
  console.log('--- user settings ---');
  for (const r of rows) {
    console.log(r.user.email, JSON.stringify({
      strictness: r.strictness, exploreShare: r.exploreShare, perChannelCap: r.perChannelCap,
      perTopicCap: r.perTopicCap, newsAllowancePerDay: r.newsAllowancePerDay, showComments: r.showComments,
    }));
  }
  console.log('--- counts ---');
  console.log(JSON.stringify({
    users: await prisma.user.count(),
    videos: await prisma.video.count(),
    channels: await prisma.youTubeChannel.count(),
    subscriptions: await prisma.subscription.count(),
    watchEvents: await prisma.watchEvent.count(),
    likes: await prisma.like.count(),
    watchLater: await prisma.watchLaterItem.count(),
    playlists: await prisma.playlist.count(),
    feedback: await prisma.feedback.count(),
    mutes: await prisma.mute.count(),
    interests: await prisma.interest.count(),
    notifications: await prisma.notification.count(),
    cacheRows: await prisma.apiCache.count(),
  }));
  console.log('--- quota ledger ---');
  console.log(JSON.stringify(await prisma.apiQuotaUsage.findMany({ orderBy: { day: 'desc' }, take: 3 })));
}

main().finally(() => prisma.$disconnect());
