/** One-off: collapses duplicate watch-history rows so history keeps one row per video. */
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const rows = await prisma.watchEvent.findMany({ orderBy: { watchedAt: 'desc' } });
  const seen = new Map<string, string>();
  const toDelete: string[] = [];
  for (const r of rows) {
    const key = `${r.userId}:${r.videoId}`;
    if (seen.has(key)) toDelete.push(r.id);
    else seen.set(key, r.id);
  }
  if (toDelete.length) {
    await prisma.watchEvent.deleteMany({ where: { id: { in: toDelete } } });
  }
  console.log(`history rows before: ${rows.length}, removed: ${toDelete.length}, kept: ${seen.size}`);
}
main().finally(() => prisma.$disconnect());
