/** Prints the local library state for a user — used to prove persistence. */
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const user = await prisma.user.findUnique({ where: { email: 'demo@calmcove.app' } });
  if (!user) { console.log('demo user missing'); return; }
  const saved = await prisma.watchLaterItem.findMany({ where: { userId: user.id }, include: { video: true } });
  const subs = await prisma.subscription.findMany({ where: { userId: user.id }, include: { channel: true } });
  const likes = await prisma.like.count({ where: { userId: user.id } });
  console.log('watch later :', saved.map((s) => s.video.youtubeId).join(', ') || '(none)');
  console.log('subscriptions:', subs.map((s) => s.channel.title).join(' | ') || '(none)');
  console.log('likes       :', likes);
}
main().finally(() => prisma.$disconnect());
