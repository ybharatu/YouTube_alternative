import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const n = await prisma.apiCache.deleteMany();
  console.log(`cleared ${n.count} cached API responses (cold cache)`);
}
main().finally(() => prisma.$disconnect());
