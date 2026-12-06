/** Removes test accounts and clears the rate-limit table after verification runs. */
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const attempts = await prisma.authAttempt.deleteMany();
  const users = await prisma.user.deleteMany({ where: { OR: [{ username: 'family' }, { username: 'wrongcode' }] } });
  console.log(`cleared ${attempts.count} rate-limit rows, removed ${users.count} test account(s)`);
  console.log('remaining accounts:', (await prisma.user.findMany({ select: { email: true } })).map(u => u.email).join(', '));
}
main().finally(() => prisma.$disconnect());
