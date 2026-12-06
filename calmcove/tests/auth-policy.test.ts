/**
 * Authentication policy: rate-limit arithmetic and the invite-code check.
 *
 * The database side lives in `lib/rate-limit.ts`; these are the pure decisions,
 * which is where the off-by-one bugs would be.
 */
import { describe, expect, it } from 'vitest';
import {
  LOGIN_IP_POLICY, LOGIN_PAIR_POLICY, SIGNUP_IP_POLICY,
  inviteMatchesExpected, inviteRequiredFrom, isWithinLimit, retryAfterSeconds, retryMessage,
} from '../lib/auth-policy';

describe('rate limit arithmetic', () => {
  it('allows attempts below the maximum and refuses at it', () => {
    expect(isWithinLimit(0, LOGIN_PAIR_POLICY)).toBe(true);
    expect(isWithinLimit(4, LOGIN_PAIR_POLICY)).toBe(true);
    expect(isWithinLimit(5, LOGIN_PAIR_POLICY)).toBe(false);
    expect(isWithinLimit(6, LOGIN_PAIR_POLICY)).toBe(false);
  });

  it('uses the documented thresholds', () => {
    expect(LOGIN_PAIR_POLICY.max).toBe(5);
    expect(LOGIN_PAIR_POLICY.windowMs).toBe(15 * 60 * 1000);
    expect(LOGIN_IP_POLICY.max).toBe(20);
    expect(SIGNUP_IP_POLICY.max).toBe(10);
    // The per-IP login ceiling must be looser than the per-email one, otherwise
    // one account's failures would lock out everyone behind the same address.
    expect(LOGIN_IP_POLICY.max).toBeGreaterThan(LOGIN_PAIR_POLICY.max);
  });

  it('counts down the remaining window and never returns zero', () => {
    const now = new Date('2026-12-06T12:00:00Z');
    const justFailed = new Date(now.getTime() - 1000);
    expect(retryAfterSeconds(justFailed, now, LOGIN_PAIR_POLICY)).toBe(15 * 60 - 1);

    const nearlyExpired = new Date(now.getTime() - (LOGIN_PAIR_POLICY.windowMs - 500));
    expect(retryAfterSeconds(nearlyExpired, now, LOGIN_PAIR_POLICY)).toBe(1);

    // A timestamp already outside the window still reports at least a second,
    // so the message never reads "try again in 0 minutes".
    const longAgo = new Date(now.getTime() - LOGIN_PAIR_POLICY.windowMs - 60_000);
    expect(retryAfterSeconds(longAgo, now, LOGIN_PAIR_POLICY)).toBe(1);
  });

  it('phrases the retry message in minutes, and never says "1 minutes"', () => {
    expect(retryMessage(1)).toContain('1 minute.');
    expect(retryMessage(60)).toContain('1 minute.');
    expect(retryMessage(61)).toContain('2 minutes');
    expect(retryMessage(900)).toContain('15 minutes');
  });
});

describe('invite code', () => {
  it('is not required when the environment variable is unset or blank', () => {
    expect(inviteRequiredFrom(undefined)).toBe(false);
    expect(inviteRequiredFrom('')).toBe(false);
    expect(inviteRequiredFrom('   ')).toBe(false);
    expect(inviteRequiredFrom('secret')).toBe(true);
  });

  it('accepts anything when no code is configured', () => {
    expect(inviteMatchesExpected('whatever', undefined)).toBe(true);
    expect(inviteMatchesExpected('', '')).toBe(true);
  });

  it('accepts the exact code, trimming surrounding whitespace', () => {
    expect(inviteMatchesExpected('cove-test-123', 'cove-test-123')).toBe(true);
    expect(inviteMatchesExpected('  cove-test-123  ', 'cove-test-123')).toBe(true);
  });

  it('rejects wrong, partial and different-length codes', () => {
    expect(inviteMatchesExpected('nope', 'cove-test-123')).toBe(false);
    expect(inviteMatchesExpected('cove-test-12', 'cove-test-123')).toBe(false);
    expect(inviteMatchesExpected('cove-test-1234', 'cove-test-123')).toBe(false);
    expect(inviteMatchesExpected('COVE-TEST-123', 'cove-test-123')).toBe(false);
    expect(inviteMatchesExpected('', 'cove-test-123')).toBe(false);
  });
});
