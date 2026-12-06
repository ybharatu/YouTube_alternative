import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const q = await prisma.apiQuotaUsage.findMany({ orderBy: { day: 'desc' }, take: 3 });
  const cache = await prisma.apiCache.groupBy({ by: ['key'], _count: { key: true } });
  const rows = await prisma.apiCache.findMany({ select: { key: true, expiresAt: true } });
  const byNamespace = new Map<string, number>();
  for (const r of rows) {
    const ns = r.key.split(':')[0];
    byNamespace.set(ns, (byNamespace.get(ns) ?? 0) + 1);
  }
  console.log('quota ledger:', JSON.stringify(q));
  console.log('cache namespaces:', JSON.stringify(Object.fromEntries(byNamespace)));
  console.log('cache rows:', cache.length);
  console.log('videos stored:', await prisma.video.count());
  console.log('channels stored:', await prisma.youTubeChannel.count());
}
main().finally(() => prisma.$disconnect());
