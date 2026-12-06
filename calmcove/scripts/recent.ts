import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const ev = await prisma.watchEvent.findMany({
    orderBy: { watchedAt: 'desc' }, take: 4,
    include: { video: { select: { youtubeId: true, title: true, isFixture: true } }, user: { select: { username: true } } },
  });
  for (const e of ev) console.log(`${e.user.username}  ${e.video.youtubeId}  fixture=${e.video.isFixture}  src=${e.source}  "${e.video.title.slice(0,52)}"`);
  console.log('quota:', JSON.stringify(await prisma.apiQuotaUsage.findMany()));
}
main().finally(() => prisma.$disconnect());
