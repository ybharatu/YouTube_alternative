import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const rows = await prisma.userSettings.findMany({ include: { user: { select: { username: true } } } });
  for (const r of rows) console.log(r.user.username, 'shortsRotation =', r.shortsRotation);
}
main().finally(() => prisma.$disconnect());
