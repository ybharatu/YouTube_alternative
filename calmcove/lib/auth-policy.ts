/**
 * Pure rate-limiting policy.
 *
 * Kept free of Prisma and Next imports so the arithmetic is unit-testable and
 * so `lib/rate-limit.ts` stays the only thing that touches the database.
 */

export interface RateLimitPolicy {
  /** Failures allowed inside the window before requests are refused. */
  max: number;
  windowMs: number;
}

/** Five bad passwords per email from one address, per 15 minutes. */
export const LOGIN_PAIR_POLICY: RateLimitPolicy = { max: 5, windowMs: 15 * 60 * 1000 };
/** A looser ceiling across all emails from one address, to blunt enumeration. */
export const LOGIN_IP_POLICY: RateLimitPolicy = { max: 20, windowMs: 15 * 60 * 1000 };
/** Sign-up attempts per address, per hour. */
export const SIGNUP_IP_POLICY: RateLimitPolicy = { max: 10, windowMs: 60 * 60 * 1000 };

/** True while the caller is still inside its allowance. */
export function isWithinLimit(failures: number, policy: RateLimitPolicy): boolean {
  return failures < policy.max;
}

/** Seconds until the oldest recorded failure falls out of the window. */
export function retryAfterSeconds(oldestFailure: Date, now: Date, policy: RateLimitPolicy): number {
  const ms = oldestFailure.getTime() + policy.windowMs - now.getTime();
  return Math.max(1, Math.ceil(ms / 1000));
}

/** "Try again in about 4 minutes" style message. */
export function retryMessage(seconds: number): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return `Too many failed attempts. Try again in about ${minutes} minute${minutes === 1 ? '' : 's'}.`;
}

/** Whether sign-up is gated by an invite code. */
export function inviteRequiredFrom(value: string | undefined | null): boolean {
  return Boolean(value?.trim());
}

/**
 * Constant-time-ish comparison of a supplied invite code.
 *
 * The length differs check leaks only the length of the expected code, which is
 * an acceptable trade for not pulling `node:crypto` into a pure module.
 */
export function inviteMatchesExpected(provided: string, expected: string | undefined | null): boolean {
  const want = expected?.trim() ?? '';
  if (!want) return true;
  const given = (provided ?? '').trim();
  if (given.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i += 1) {
    diff |= given.charCodeAt(i) ^ want.charCodeAt(i);
  }
  return diff === 0;
}
