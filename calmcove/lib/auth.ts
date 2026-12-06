import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { prisma } from './db';

export { hashPassword, verifyPassword } from './password';

export const SESSION_COOKIE = 'calmcove_session';

/**
 * Session tokens for every account signed in on this device, so switching does
 * not mean retyping a password.
 *
 * Each entry is `{ id, token }`. The `id` is what the switcher puts in a form;
 * the token never reaches the DOM, so an XSS cannot read a credential out of the
 * page the way it could if the token were a form value. Both cookies are
 * httpOnly, secure in production, and SameSite=Lax.
 *
 * The trade to be aware of: a device with several accounts holds several valid
 * credentials, so stealing this cookie is worth more than stealing one session.
 */
const ACCOUNTS_COOKIE = 'calmcove_accounts';
export const MAX_DEVICE_ACCOUNTS = 5;
const SESSION_DAYS = 30;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

function sessionCookieOptions(expiresAt: Date) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    secure: process.env.NODE_ENV === 'production',
    expires: expiresAt,
  };
}

interface DeviceEntry {
  id: string;
  token: string;
}

async function readDeviceEntries(): Promise<DeviceEntry[]> {
  const store = await cookies();
  const raw = store.get(ACCOUNTS_COOKIE)?.value;
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((e): e is DeviceEntry =>
        typeof e === 'object' && e !== null
        && typeof (e as DeviceEntry).id === 'string'
        && typeof (e as DeviceEntry).token === 'string')
      .slice(0, MAX_DEVICE_ACCOUNTS);
  } catch {
    return [];
  }
}

async function writeDeviceEntries(entries: DeviceEntry[]): Promise<void> {
  const store = await cookies();
  store.set(ACCOUNTS_COOKIE, JSON.stringify(entries.slice(0, MAX_DEVICE_ACCOUNTS)), {
    ...sessionCookieOptions(new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000)),
  });
}

/** Creates a session row, makes it active, and remembers it on this device. */
export async function createSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const session = await prisma.session.create({
    data: { userId, tokenHash: hashToken(token), expiresAt },
  });

  const store = await cookies();
  store.set(SESSION_COOKIE, token, sessionCookieOptions(expiresAt));

  // Newest first, and never twice.
  const entries = await readDeviceEntries();
  await writeDeviceEntries([{ id: session.id, token }, ...entries.filter((e) => e.token !== token)]);
}

/** Clears the active session only; other accounts on the device stay signed in. */
export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    const hash = hashToken(token);
    await prisma.session.deleteMany({ where: { tokenHash: hash } });
    const entries = await readDeviceEntries();
    await writeDeviceEntries(entries.filter((e) => e.token !== token));
  }
  store.delete(SESSION_COOKIE);
}

export interface DeviceAccount {
  /** Session id — safe to put in a form; the token is not. */
  id: string;
  userId: string;
  username: string;
  email: string;
  active: boolean;
}

/**
 * The accounts signed in on this device, newest first.
 *
 * Entries whose session has expired or been revoked are dropped and pruned, so
 * signing out elsewhere removes the account from the switcher.
 */
export async function listDeviceAccounts(): Promise<DeviceAccount[]> {
  const entries = await readDeviceEntries();
  if (entries.length === 0) return [];

  const store = await cookies();
  const activeToken = store.get(SESSION_COOKIE)?.value ?? null;

  const sessions = await prisma.session.findMany({
    where: { tokenHash: { in: entries.map((e) => hashToken(e.token)) }, expiresAt: { gt: new Date() } },
    include: { user: { select: { id: true, email: true, username: true } } },
  });
  const byHash = new Map(sessions.map((s) => [s.tokenHash, s]));

  const accounts: DeviceAccount[] = [];
  const survivors: DeviceEntry[] = [];
  for (const entry of entries) {
    const session = byHash.get(hashToken(entry.token));
    if (!session) continue;
    survivors.push(entry);
    accounts.push({
      id: entry.id,
      userId: session.user.id,
      username: session.user.username,
      email: session.user.email,
      active: entry.token === activeToken,
    });
  }
  if (survivors.length !== entries.length) await writeDeviceEntries(survivors);
  return accounts;
}

/** Makes a remembered account active. Returns false if it is no longer valid. */
export async function setActiveAccount(sessionId: string): Promise<boolean> {
  const entries = await readDeviceEntries();
  const entry = entries.find((e) => e.id === sessionId);
  if (!entry) return false;

  const session = await prisma.session.findUnique({ where: { tokenHash: hashToken(entry.token) } });
  if (!session || session.expiresAt.getTime() < Date.now()) {
    await writeDeviceEntries(entries.filter((e) => e.id !== sessionId));
    return false;
  }
  const store = await cookies();
  store.set(SESSION_COOKIE, entry.token, sessionCookieOptions(session.expiresAt));
  return true;
}

/** Forgets one account on this device and revokes its session. */
export async function forgetAccount(sessionId: string): Promise<void> {
  const entries = await readDeviceEntries();
  const entry = entries.find((e) => e.id === sessionId);
  const rest = entries.filter((e) => e.id !== sessionId);
  if (entry) await prisma.session.deleteMany({ where: { tokenHash: hashToken(entry.token) } });
  await writeDeviceEntries(rest);
}

/** Signs out of every account on this device. */
export async function forgetAllAccounts(): Promise<void> {
  const entries = await readDeviceEntries();
  if (entries.length > 0) {
    await prisma.session.deleteMany({ where: { tokenHash: { in: entries.map((e) => hashToken(e.token)) } } });
  }
  await writeDeviceEntries([]);
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

/**
 * Looks up a user by email *or* username.
 *
 * Prefers an email match, then an exact username, then a lowercased username —
 * usernames are stored as typed, and `mode: 'insensitive'` is not available on
 * SQLite, so the lowercased attempt covers people who type their name with
 * different capitalisation.
 */
export async function findUserByIdentifier(identifier: string) {
  const trimmed = identifier.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  return (
    (await prisma.user.findUnique({ where: { email: lower } }))
    ?? (await prisma.user.findUnique({ where: { username: trimmed } }))
    ?? (await prisma.user.findUnique({ where: { username: lower } }))
  );
}

/**
 * A correctly-shaped hash used to equalise timing when no account matched.
 *
 * It must survive `verifyPassword`'s format check (`scrypt$salt$hash`) or that
 * function returns early and the timing difference it exists to hide comes back.
 * 16-byte salt, 64-byte hash, all zeroes.
 */
export const DUMMY_PASSWORD_HASH =
  `scrypt$${'0'.repeat(32)}$${'0'.repeat(128)}`;

export interface SessionUser {
  id: string;
  email: string;
  username: string;
}

/** Reads and validates the session cookie. Returns null when not signed in. */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { select: { id: true, email: true, username: true } } },
  });
  if (!session) return null;
  if (session.expiresAt.getTime() < Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  return session.user;
}

/**
 * Server-side guard for pages that need a signed-in user. Redirects to /login
 * with a `next` parameter so the user lands back where they were.
 */
export async function requireUser(next?: string): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect(next ? `/login?next=${encodeURIComponent(next)}` : '/login');
  }
  return user;
}

/** Guard for server actions and route handlers: returns null instead of redirecting. */
export async function requireUserOrNull(): Promise<SessionUser | null> {
  return getCurrentUser();
}
