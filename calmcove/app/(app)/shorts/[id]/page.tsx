import { notFound } from 'next/navigation';
import { ShortPlayer, type ShortNeighbour } from '@/components/ShortPlayer';
import { WatchRecorder } from '@/components/WatchRecorder';
import { requireUser } from '@/lib/auth';
import { getVideoForWatch } from '@/lib/feed';
import { getSubscriptionState } from '@/lib/library';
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
  searchParams: Promise<{ win?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await requireUser(`/shorts/${id}`);
  const settings = await getSettings(user.id);

  // The window the grid was showing, carried in the URL. Absent for a shared or
  // bookmarked link, in which case we still play the video, just without
  // neighbours.
  const window = (sp.win ?? '').split(',').map((v) => v.trim()).filter(Boolean);
  const index = window.indexOf(id);

  const hrefFor = (videoId: string) => `/shorts/${videoId}?win=${encodeURIComponent(window.join(','))}`;

  const current = await getVideoForWatch(id);
  if (!current) notFound();

  const title = current.title;
  const channelTitle = current.channel?.title ?? '';
  const channelYoutubeId = current.channel?.youtubeId ?? '';
  const subscribed = channelYoutubeId
    ? await getSubscriptionState(user.id, channelYoutubeId)
    : false;
  let prev: ShortNeighbour | null = null;
  let next: ShortNeighbour | null = null;
  let position = 0;
  let total = window.length;

  if (index >= 0) {
    position = index;
    const beforeId = index > 0 ? window[index - 1] : null;
    const afterId = index < window.length - 1 ? window[index + 1] : null;
    prev = beforeId ? { youtubeId: beforeId, title: '', href: hrefFor(beforeId) } : null;
    next = afterId ? { youtubeId: afterId, title: '', href: hrefFor(afterId) } : null;
  } else {
    total = 1;
  }

  return (
    <>
      <WatchRecorder youtubeId={id} source="shorts" />
      <ShortPlayer
        youtubeId={id}
        title={title}
        channelTitle={channelTitle}
        channelYoutubeId={channelYoutubeId}
        subscribed={subscribed}
        autoplay={settings.autoplay}
        prev={prev}
        next={next}
        position={position}
        total={total}
      />
    </>
  );
}
