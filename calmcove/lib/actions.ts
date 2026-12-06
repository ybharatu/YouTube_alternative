'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { prisma } from './db';
import {
  DUMMY_PASSWORD_HASH, createSession, destroySession, findUserByIdentifier,
  forgetAccount, forgetAllAccounts, getCurrentUser, hashPassword, listDeviceAccounts,
  requireUser, setActiveAccount, verifyPassword,
} from './auth';
import { parseBulkValues } from './bulk-input';
import { getSettings } from './user-context';
import {
  LOGIN_IP_POLICY, LOGIN_PAIR_POLICY, SIGNUP_IP_POLICY,
  checkLimit, clearFailures, getClientIp, inviteMatches, inviteRequired, recordFailure, retryMessage,
} from './rate-limit';
import { ensureVideos } from './youtube/ingest';

export interface ActionState {
  ok: boolean;
  error?: string;
  message?: string;
}

const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  username: z.string().trim().min(2, 'Username must be at least 2 characters.').max(32),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(200),
});

/** Creates a local account. CalmCove has no third-party identity provider. */
export async function signUpAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ip = await getClientIp();
  const signupKey = `signup:ip:${ip}`;
  const signupLimit = await checkLimit(signupKey, SIGNUP_IP_POLICY);
  if (!signupLimit.allowed) {
    return { ok: false, error: retryMessage(signupLimit.retryAfterSeconds) };
  }

  // Invite gate. Off when CALMCOVE_INVITE_CODE is unset, which is intended for
  // local development only — DEPLOY.md says to set it in production.
  if (inviteRequired() && !inviteMatches(String(formData.get('inviteCode') ?? ''))) {
    await recordFailure(signupKey);
    return { ok: false, error: 'That invite code is not valid.' };
  }

  const parsed = credentialsSchema.safeParse({
    email: formData.get('email'),
    username: formData.get('username'),
    password: formData.get('password'),
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid details.' };
  }
  const { email, username, password } = parsed.data;

  const clash = await prisma.user.findFirst({
    where: { OR: [{ email }, { username }] },
    select: { email: true },
  });
  if (clash) {
    return { ok: false, error: 'An account with that email or username already exists.' };
  }

  const user = await prisma.user.create({
    data: { email, username, passwordHash: await hashPassword(password) },
  });
  // Settings row and a starter interest keep the first feed non-empty in demo mode.
  await getSettings(user.id);
  await clearFailures(signupKey);
  await createSession(user.id);
  redirect('/');
}

export async function signInAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  // Accepts either an email address or a username. The field is still called
  // `email` on older forms, so both names are read.
  const identifier = String(formData.get('identifier') ?? formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  const next = String(formData.get('next') ?? '/');
  if (!identifier || !password) {
    return { ok: false, error: 'Enter your email or username, and your password.' };
  }
  const email = identifier.toLowerCase();

  // Two limits, because either one alone is easy to defeat: per (IP + email)
  // stops password guessing against one account, per IP stops address rotation.
  const ip = await getClientIp();
  const pairKey = `login:pair:${ip}:${email}`;
  const ipKey = `login:ip:${ip}`;
  const [pairLimit, ipLimit] = await Promise.all([
    checkLimit(pairKey, LOGIN_PAIR_POLICY),
    checkLimit(ipKey, LOGIN_IP_POLICY),
  ]);
  if (!pairLimit.allowed) return { ok: false, error: retryMessage(pairLimit.retryAfterSeconds) };
  if (!ipLimit.allowed) return { ok: false, error: retryMessage(ipLimit.retryAfterSeconds) };

  const found = await findUserByIdentifier(identifier);
  // Always run the hash comparison, even with no account, so the response time
  // does not reveal whether the email or username exists.
  const okPassword = await verifyPassword(password, found?.passwordHash ?? DUMMY_PASSWORD_HASH);
  if (!found || !okPassword) {
    // The message is the same whether the account exists or not, for the same
    // reason — and it names all three possibilities.
    await Promise.all([recordFailure(pairKey), recordFailure(ipKey)]);
    return { ok: false, error: 'Incorrect email, username or password.' };
  }
  await Promise.all([clearFailures(pairKey), clearFailures(ipKey)]);
  await createSession(found.id);
  redirect(next.startsWith('/') ? next : '/');
}

/**
 * Signs out of the active account only.
 *
 * Other accounts signed in on this device stay put, so this switches to the next
 * one rather than dumping the viewer back at the login screen.
 */
export async function signOutAction(): Promise<void> {
  const user = await getCurrentUser();
  const remaining = (await listDeviceAccounts()).filter((a) => a.userId !== user?.id);
  await destroySession();

  const nextAccount = remaining[0];
  if (nextAccount && (await setActiveAccount(nextAccount.id))) redirect('/');
  redirect('/login');
}

/** Switches the active account on this device. No password required. */
export async function switchAccountAction(formData: FormData): Promise<void> {
  const sessionId = String(formData.get('sessionId') ?? '');
  const next = String(formData.get('next') ?? '/');
  const ok = await setActiveAccount(sessionId);
  redirect(ok ? (next.startsWith('/') ? next : '/') : '/login');
}

/** Removes one account from this device and revokes its session. */
export async function removeAccountAction(formData: FormData): Promise<void> {
  const sessionId = String(formData.get('sessionId') ?? '');
  const current = await getCurrentUser();
  const accounts = await listDeviceAccounts();
  const target = accounts.find((a) => a.id === sessionId);
  if (!target) redirect('/');

  const wasActive = target.userId === current?.id;
  await forgetAccount(sessionId);

  if (wasActive) {
    const nextAccount = (await listDeviceAccounts())[0];
    if (nextAccount && (await setActiveAccount(nextAccount.id))) redirect('/');
    redirect('/login');
  }
  redirect('/');
}

/** Signs out of every account on this device. */
export async function signOutAllAction(): Promise<void> {
  await forgetAllAccounts();
  redirect('/login');
}

/** Demo/try-it account used for the hand-off. */
export async function demoSignInAction(): Promise<void> {
  const email = 'demo@calmcove.app';
  let user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    user = await prisma.user.create({
      data: {
        email,
        username: 'demo',
        passwordHash: await hashPassword('calmcove-demo-2026'),
      },
    });
    await getSettings(user.id);
    await prisma.interest.createMany({
      data: [
        { userId: user.id, topic: 'nature', weight: 1.2 },
        { userId: user.id, topic: 'learning', weight: 1 },
        { userId: user.id, topic: 'music', weight: 0.8 },
      ],
    });
  }
  await createSession(user.id);
  redirect('/');
}

// --------------------------------------------------------------- local library

/** Resolves a YouTube id to a local row, fetching metadata when it is missing. */
async function localVideoId(youtubeId: string): Promise<string | null> {
  const existing = await prisma.video.findUnique({ where: { youtubeId }, select: { id: true } });
  if (existing) return existing.id;
  try {
    const rows = await ensureVideos([youtubeId], 6 * 60 * 60 * 1000);
    return rows[0]?.id ?? null;
  } catch {
    return null;
  }
}

export async function toggleSubscriptionAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  const channelYoutubeId = String(formData.get('channelYoutubeId') ?? '');
  const channelTitle = String(formData.get('channelTitle') ?? 'Unknown channel');
  if (!channelYoutubeId) return;

  const channel = await prisma.youTubeChannel.upsert({
    where: { youtubeId: channelYoutubeId },
    create: { youtubeId: channelYoutubeId, title: channelTitle },
    update: {},
  });
  const existing = await prisma.subscription.findUnique({
    where: { userId_channelId: { userId: user.id, channelId: channel.id } },
  });
  if (existing) {
    await prisma.subscription.delete({ where: { id: existing.id } });
  } else {
    await prisma.subscription.create({ data: { userId: user.id, channelId: channel.id } });
  }
  revalidatePath('/', 'layout');
}

export async function toggleLikeAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  const youtubeId = String(formData.get('youtubeId') ?? '');
  const videoId = await localVideoId(youtubeId);
  if (!videoId) return;

  const existing = await prisma.like.findUnique({
    where: { userId_videoId: { userId: user.id, videoId } },
  });
  if (existing) await prisma.like.delete({ where: { id: existing.id } });
  else await prisma.like.create({ data: { userId: user.id, videoId } });

  revalidatePath('/', 'layout');
}

export async function toggleWatchLaterAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  const youtubeId = String(formData.get('youtubeId') ?? '');
  const videoId = await localVideoId(youtubeId);
  if (!videoId) return;

  const existing = await prisma.watchLaterItem.findUnique({
    where: { userId_videoId: { userId: user.id, videoId } },
  });
  if (existing) await prisma.watchLaterItem.delete({ where: { id: existing.id } });
  else await prisma.watchLaterItem.create({ data: { userId: user.id, videoId } });

  revalidatePath('/', 'layout');
}

/**
 * Records a watch. Called once per watch-page mount by the client recorder.
 *
 * History keeps one row per video: re-watching moves the existing entry to the
 * top instead of inserting a duplicate, which is how the reference behaves and
 * keeps the history page readable. The write is therefore idempotent, so React's
 * development double-invoke cannot create extra rows.
 */
export async function recordWatchAction(youtubeId: string, source: string, secondsWatched = 0): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  const videoId = await localVideoId(youtubeId);
  if (!videoId) return;

  const existing = await prisma.watchEvent.findFirst({
    where: { userId: user.id, videoId },
    orderBy: { watchedAt: 'desc' },
  });

  if (existing) {
    await prisma.watchEvent.update({
      where: { id: existing.id },
      data: {
        watchedAt: new Date(),
        source: source.slice(0, 32),
        secondsWatched: Math.max(existing.secondsWatched, Math.round(secondsWatched)),
      },
    });
    return;
  }

  await prisma.watchEvent.create({
    data: { userId: user.id, videoId, source: source.slice(0, 32), secondsWatched: Math.round(secondsWatched) },
  });
}

export async function clearHistoryAction(): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  await prisma.watchEvent.deleteMany({ where: { userId: user.id } });
  revalidatePath('/', 'layout');
}

export async function removeHistoryItemAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  const id = String(formData.get('eventId') ?? '');
  // Ownership is enforced in the delete filter, not by trusting the id alone.
  await prisma.watchEvent.deleteMany({ where: { id, userId: user.id } });
  revalidatePath('/', 'layout');
}

// ------------------------------------------------------------------- feedback

const FEEDBACK_KINDS = ['calming', 'stressful', 'not_now', 'block_channel', 'block_topic'] as const;
type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

/**
 * Records per-video feedback. Tapping the same control twice removes it, so the
 * buttons are reversible. `block_*` also writes a mute, which is what actually
 * removes future items from the feed.
 */
export async function setFeedbackAction(youtubeId: string, kind: FeedbackKind): Promise<void> {
  const user = await getCurrentUser();
  if (!user || !FEEDBACK_KINDS.includes(kind)) return;
  const video = await prisma.video.findUnique({
    where: { youtubeId },
    include: { channel: true },
  });
  if (!video) return;

  const topic = video.topic ?? null;
  const existing = await prisma.feedback.findUnique({
    where: { userId_videoId_kind: { userId: user.id, videoId: video.id, kind } },
  });

  if (existing) {
    await prisma.feedback.delete({ where: { id: existing.id } });
  } else {
    await prisma.feedback.create({
      data: { userId: user.id, videoId: video.id, kind, topic },
    });
    if (kind === 'block_channel' && video.channel) {
      await prisma.mute.upsert({
        where: { userId_kind_value: { userId: user.id, kind: 'channel', value: video.channel.youtubeId } },
        create: { userId: user.id, kind: 'channel', value: video.channel.youtubeId },
        update: {},
      });
    }
    if (kind === 'block_topic' && topic) {
      await prisma.mute.upsert({
        where: { userId_kind_value: { userId: user.id, kind: 'topic', value: topic } },
        create: { userId: user.id, kind: 'topic', value: topic },
        update: {},
      });
    }
  }
  revalidatePath('/', 'layout');
}

// ---------------------------------------------------------------------- mutes

export async function addMuteAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  const kind = String(formData.get('kind') ?? '');
  if (!['topic', 'keyword', 'channel'].includes(kind)) return;

  // One or many, comma or newline separated.
  const values = parseBulkValues(String(formData.get('value') ?? ''), 80);
  if (values.length === 0) return;

  // Existing values, matched case-insensitively. The unique index is exact-match,
  // so without this "Politics" would be added alongside an existing "politics" as
  // a second row that filters exactly the same content.
  const existing = await prisma.mute.findMany({
    where: { userId: user.id, kind },
    select: { value: true },
  });
  const have = new Set(existing.map((m) => m.value.toLowerCase()));

  const toAdd = values.filter((value) => !have.has(value.toLowerCase()));
  if (toAdd.length === 0) return;

  // No `skipDuplicates`: Prisma does not support it on SQLite. The filter above
  // is what removes duplicates, so it is not needed anyway.
  await prisma.mute.createMany({
    data: toAdd.map((value) => ({ userId: user.id, kind, value })),
  });
  revalidatePath('/', 'layout');
}

export async function removeMuteAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  const id = String(formData.get('id') ?? '');
  await prisma.mute.deleteMany({ where: { id, userId: user.id } });
  revalidatePath('/', 'layout');
}

// ------------------------------------------------------------------ interests

export async function addInterestAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;

  // One or many, comma or newline separated.
  const topics = parseBulkValues(String(formData.get('topic') ?? ''), 40).map((t) => t.toLowerCase());
  if (topics.length === 0) return;

  for (const topic of topics) {
    const existing = await prisma.interest.findUnique({
      where: { userId_topic: { userId: user.id, topic } },
    });
    if (existing) {
      // Re-adding a topic you already follow nudges its weight up, which is the
      // established behaviour for the single-value form.
      await prisma.interest.update({
        where: { id: existing.id },
        data: { weight: Math.min(2, existing.weight + 0.2) },
      });
    } else {
      await prisma.interest.create({ data: { userId: user.id, topic, weight: 1 } });
    }
  }
  revalidatePath('/', 'layout');
}

export async function removeInterestAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  const id = String(formData.get('id') ?? '');
  await prisma.interest.deleteMany({ where: { id, userId: user.id } });
  revalidatePath('/', 'layout');
}

// ------------------------------------------------------------------- settings

export async function updateSettingsAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser('/settings');
  const num = (key: string, fallback: number, min: number, max: number) => {
    const raw = Number(formData.get(key));
    if (!Number.isFinite(raw)) return fallback;
    return Math.max(min, Math.min(max, Math.round(raw)));
  };
  const strictnessRaw = String(formData.get('strictness') ?? 'balanced');
  const strictness = ['relaxed', 'balanced', 'strict'].includes(strictnessRaw) ? strictnessRaw : 'balanced';
  const reminderRaw = String(formData.get('dailyReminderMinutes') ?? '').trim();

  const exploreShareRaw = Number(formData.get('exploreShare'));
  const exploreShare = Number.isFinite(exploreShareRaw)
    ? Math.max(0, Math.min(0.5, exploreShareRaw / 100))
    : 0.18;

  await prisma.userSettings.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      strictness,
      exploreShare,
      perChannelCap: num('perChannelCap', 2, 1, 10),
      perTopicCap: num('perTopicCap', 4, 1, 10),
      newsAllowancePerDay: num('newsAllowancePerDay', 2, 0, 20),
      hideViewCounts: formData.get('hideViewCounts') === 'on',
      hideLikeCounts: formData.get('hideLikeCounts') === 'on',
      showComments: formData.get('showComments') === 'on',
      autoplay: formData.get('autoplay') === 'on',
      dailyReminderMinutes: reminderRaw === '' ? null : num('dailyReminderMinutes', 30, 5, 600),
      toxicityCheckEnabled: formData.get('toxicityCheckEnabled') === 'on',
      llmClassifierEnabled: formData.get('llmClassifierEnabled') === 'on',
    },
    update: {
      strictness,
      exploreShare,
      perChannelCap: num('perChannelCap', 2, 1, 10),
      perTopicCap: num('perTopicCap', 4, 1, 10),
      newsAllowancePerDay: num('newsAllowancePerDay', 2, 0, 20),
      hideViewCounts: formData.get('hideViewCounts') === 'on',
      hideLikeCounts: formData.get('hideLikeCounts') === 'on',
      showComments: formData.get('showComments') === 'on',
      autoplay: formData.get('autoplay') === 'on',
      dailyReminderMinutes: reminderRaw === '' ? null : num('dailyReminderMinutes', 30, 5, 600),
      toxicityCheckEnabled: formData.get('toxicityCheckEnabled') === 'on',
      llmClassifierEnabled: formData.get('llmClassifierEnabled') === 'on',
    },
  });
  revalidatePath('/', 'layout');
  return { ok: true, message: 'Settings saved.' };
}

// ------------------------------------------------------------------ playlists

export async function createPlaylistAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  const name = String(formData.get('name') ?? '').trim().slice(0, 60);
  if (!name) return;
  await prisma.playlist.create({
    data: { userId: user.id, name, description: String(formData.get('description') ?? '').slice(0, 200) },
  });
  revalidatePath('/', 'layout');
}

export async function deletePlaylistAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  const id = String(formData.get('playlistId') ?? '');
  await prisma.playlist.deleteMany({ where: { id, userId: user.id } });
  revalidatePath('/', 'layout');
}

export async function addToPlaylistAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  const playlistId = String(formData.get('playlistId') ?? '');
  const youtubeId = String(formData.get('youtubeId') ?? '');
  const playlist = await prisma.playlist.findFirst({ where: { id: playlistId, userId: user.id } });
  if (!playlist) return;
  const videoId = await localVideoId(youtubeId);
  if (!videoId) return;
  const count = await prisma.playlistItem.count({ where: { playlistId } });
  await prisma.playlistItem.upsert({
    where: { playlistId_videoId: { playlistId, videoId } },
    create: { playlistId, videoId, position: count },
    update: {},
  });
  revalidatePath('/', 'layout');
}

export async function removeFromPlaylistAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  const itemId = String(formData.get('itemId') ?? '');
  const item = await prisma.playlistItem.findUnique({
    where: { id: itemId }, include: { playlist: { select: { userId: true } } },
  });
  if (!item || item.playlist.userId !== user.id) return;
  await prisma.playlistItem.delete({ where: { id: itemId } });
  revalidatePath('/', 'layout');
}

// -------------------------------------------------------------- notifications

export async function markNotificationsReadAction(): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  await prisma.notification.updateMany({
    where: { userId: user.id, readAt: null },
    data: { readAt: new Date() },
  });
  revalidatePath('/', 'layout');
}

export async function markOneNotificationReadAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  const id = String(formData.get('id') ?? '');
  await prisma.notification.updateMany({
    where: { id, userId: user.id },
    data: { readAt: new Date() },
  });
  revalidatePath('/', 'layout');
}

/**
 * Creates notifications for the newest uploads from subscribed channels that the
 * user has not been told about yet, capped at 2 per channel so it cannot flood.
 * Entirely local: nothing is sent anywhere.
 */
export async function syncNotificationsAction(): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  const subs = await prisma.subscription.findMany({
    where: { userId: user.id },
    include: {
      channel: {
        include: { videos: { orderBy: { publishedAt: 'desc' }, take: 2 } },
      },
    },
  });
  for (const sub of subs) {
    for (const video of sub.channel.videos) {
      const exists = await prisma.notification.findFirst({
        where: { userId: user.id, videoId: video.id, kind: 'new_upload' },
      });
      if (exists) continue;
      await prisma.notification.create({
        data: {
          userId: user.id,
          kind: 'new_upload',
          title: `${sub.channel.title} uploaded a video`,
          body: video.title,
          channelId: sub.channel.id,
          videoId: video.id,
        },
      });
    }
  }
  revalidatePath('/', 'layout');
}
