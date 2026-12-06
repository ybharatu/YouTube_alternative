import { notFound } from 'next/navigation';
import { ShortPlayer, type ShortNeighbour } from '@/components/ShortPlayer';
import { WatchRecorder } from '@/components/WatchRecorder';
import { requireUser } from '@/lib/auth';
import { buildShortsFeedPages, getVideoForWatch } from '@/lib/feed';
import { getShortsRotation } from '@/lib/library';
import { getSettings } from '@/lib/user-context';

export const dynamic = 'force-dynamic';

/**
 * Full-screen player for one Short.
 *
 * The `w` query parameter carries the rotation window the viewer came from, so
 * "previous" and "next" walk the exact set they were looking at rather than a
 * freshly rotated one. Closing the player goes back in history, which restores
 * the grid from Next's client cache — the same shorts, in the same order.
 *
 * There is no autoplay unless the viewer enabled it, and no wrap-around: the set
 * ends. Both are deliberate, and both differ from YouTube's Shorts on purpose.
 */
export default async function ShortFullPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ w?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await requireUser(`/shorts/${id}`);

  const [settings, storedRotation] = await Promise.all([
    getSettings(user.id),
    getShortsRotation(user.id),
  ]);

  // Prefer the window in the URL; fall back to whatever is stored, without
  // advancing it (only the grid advances the rotation).
  const requested = Number(sp.w);
  const block = Number.isFinite(requested) && requested >= 0 ? Math.floor(requested) : storedRotation;

  const { pages } = await buildShortsFeedPages(user.id, 1, block);
  const items = pages[0]?.items ?? [];
  const index = items.findIndex((v) => v.video.youtubeId === id);

  const hrefFor = (videoId: string) => `/shorts/${videoId}?w=${block}`;

  let title: string;
  let channelTitle: string;
  let prev: ShortNeighbour | null = null;
  let next: ShortNeighbour | null = null;
  let position = 0;
  let total = items.length;

  if (index >= 0) {
    const here = items[index];
    title = here.video.title;
    channelTitle = here.video.channelTitle;
    position = index;

    const before = items[index - 1];
    const after = items[index + 1];
    prev = before
      ? { youtubeId: before.video.youtubeId, title: before.video.title, href: hrefFor(before.video.youtubeId) }
      : null;
    next = after
      ? { youtubeId: after.video.youtubeId, title: after.video.title, href: hrefFor(after.video.youtubeId) }
      : null;
  } else {
    // Opened from a shared link, or the set has moved on since. Play it anyway
    // with no neighbours rather than showing a dead end.
    const fallback = await getVideoForWatch(id);
    if (!fallback) notFound();
    title = fallback.title;
    channelTitle = fallback.channel?.title ?? '';
    total = 1;
  }

  return (
    <>
      <WatchRecorder youtubeId={id} source="shorts" />
      <ShortPlayer
        youtubeId={id}
        title={title}
        channelTitle={channelTitle}
        autoplay={settings.autoplay}
        prev={prev}
        next={next}
        position={position}
        total={total}
      />
    </>
  );
}
