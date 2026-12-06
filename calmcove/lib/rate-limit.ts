import 'server-only';
import { headers } from 'next/headers';
import { prisma } from './db';
import {
  inviteMatchesExpected, inviteRequiredFrom, isWithinLimit, retryAfterSeconds,
  type RateLimitPolicy,
} from './auth-policy';

export {
  LOGIN_IP_POLICY, LOGIN_PAIR_POLICY, SIGNUP_IP_POLICY,
  isWithinLimit, retryAfterSeconds, retryMessage,
} from './auth-policy';
export type { RateLimitPolicy } from './auth-policy';

/**
 * Small SQLite-backed rate limiter for the authentication endpoints.
 *
 * Two things matter here:
 *
 * 1. **Login is limited per (IP + email) *and* per IP.** Limiting only per email
 *    lets anyone lock a known account out; limiting only per IP lets an attacker
 *    rotate addresses. Both are checked.
 * 2. **Only failures count.** A successful sign-in clears the record, so ordinary
 *    use never trips the limit.
 *
 * There is no external dependency and no in-memory state, so it behaves the same
 * across restarts and is shared by every request.
 */

/** How long attempt rows are kept before opportunistic cleanup. */
const RETENTION_MS = 24 * 60 * 60 * 1000;

/* --------------------------------------------------------------- the client */

/**
 * Best-effort client address. Fly.io and most proxies set `x-forwarded-for`;
 * the left-most entry is the original client. Falls back to `unknown`, which
 * still rate-limits, just more coarsely.
 */
export async function getClientIp(): Promise<string> {
  const store = await headers();
  const forwarded = store.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const real = store.get('x-real-ip')?.trim();
  if (real) return real.slice(0, 64);
  return 'unknown';
}

/* ------------------------------------------------------------- persistence */

export interface LimitStatus {
  allowed: boolean;
  failures: number;
  retryAfterSeconds: number;
}

/** Counts recent failures for one key and decides whether to allow the attempt. */
export async function checkLimit(
  key: string,
  policy: RateLimitPolicy,
  now = new Date(),
): Promise<LimitStatus> {
  const since = new Date(now.getTime() - policy.windowMs);
  const failures = await prisma.authAttempt.findMany({
    where: { key, succeeded: false, createdAt: { gte: since } },
    orderBy: { createdAt: 'asc' },
    select: { createdAt: true },
  });

  if (isWithinLimit(failures.length, policy)) {
    return { allowed: true, failures: failures.length, retryAfterSeconds: 0 };
  }
  const oldest = failures[0]?.createdAt ?? now;
  return {
    allowed: false,
    failures: failures.length,
    retryAfterSeconds: retryAfterSeconds(oldest, now, policy),
  };
}

/** Records one failed attempt and prunes rows past the retention window. */
export async function recordFailure(key: string): Promise<void> {
  await prisma.authAttempt.create({ data: { key, succeeded: false } });
  const cutoff = new Date(Date.now() - RETENTION_MS);
  await prisma.authAttempt.deleteMany({ where: { createdAt: { lt: cutoff } } }).catch(() => undefined);
}

/** Clears the record after a successful sign-in. */
export async function clearFailures(key: string): Promise<void> {
  await prisma.authAttempt.deleteMany({ where: { key } }).catch(() => undefined);
}

/* ------------------------------------------------------------ invite codes */

/**
 * Whether sign-up is gated by an invite code.
 *
 * When `CALMCOVE_INVITE_CODE` is unset the app is open — that is the right
 * behaviour for local development and a loud thing to get wrong in production,
 * so DEPLOY.md tells you to set it.
 */
export function inviteRequired(): boolean {
  return inviteRequiredFrom(process.env.CALMCOVE_INVITE_CODE);
}

/** Constant-time-ish comparison of the supplied invite code. */
export function inviteMatches(provided: string): boolean {
  return inviteMatchesExpected(provided, process.env.CALMCOVE_INVITE_CODE);
}
