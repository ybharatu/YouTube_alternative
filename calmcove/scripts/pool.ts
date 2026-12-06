import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const total = await prisma.video.count();
  const shorts = await prisma.video.count({ where: { durationSeconds: { lte: 60, gt: 0 } } });
  const known = await prisma.video.count({ where: { durationSeconds: { not: null } } });
  const unknown = await prisma.video.count({ where: { durationSeconds: null } });
  console.log(`videos cached: ${total} (${known} with a known length, ${unknown} unknown)`);
  console.log(`of those, shorts (<=60s): ${shorts}`);
  const bySource = await prisma.video.groupBy({ by: ['topic'], _count: { _all: true }, where: { durationSeconds: { lte: 60, gt: 0 } } });
  console.log('shorts by topic:', JSON.stringify(bySource.map(b => [b.topic, b._count._all])));
  const cache = await prisma.apiCache.findMany({ select: { key: true } });
  const ns = new Map<string, number>();
  for (const c of cache) { const k = c.key.split(':')[0]; ns.set(k, (ns.get(k) ?? 0) + 1); }
  console.log('cache namespaces:', JSON.stringify(Object.fromEntries(ns)));
}
main().finally(() => prisma.$disconnect());
