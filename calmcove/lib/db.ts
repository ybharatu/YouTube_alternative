import { PrismaClient } from '@prisma/client';

/**
 * Single Prisma client for the process. Next.js dev mode reloads modules, so a
 * cached global avoids exhausting SQLite connections.
 */
const globalForPrisma = globalThis as unknown as { calmcovePrisma?: PrismaClient };

export const prisma = globalForPrisma.calmcovePrisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.calmcovePrisma = prisma;
}
