import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const user = await prisma.user.findUnique({ where: { email: 'demo@calmcove.app' } });
  if (!user) return;
  const subs = await prisma.subscription.findMany({ where: { userId: user.id }, include: { channel: true } });
  console.log('demo subscriptions:');
  for (const s of subs) console.log(`  ${s.channel.youtubeId}  "${s.channel.title}"`);
  const v = await prisma.video.findUnique({ where: { youtubeId: 'KUFkneOCFos' }, include: { channel: true } });
  console.log('video KUFkneOCFos channel:', v?.channel?.youtubeId, `"${v?.channel?.title}"`);
  console.log('subscribed to that channel:', subs.some(s => s.channel.youtubeId === v?.channel?.youtubeId));
}
main().finally(() => prisma.$disconnect());
