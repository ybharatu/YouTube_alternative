import { ChannelAvatar } from '@/components/ChannelAvatar';
import Link from 'next/link';
import { Comments } from '@/components/Comments';
import { NoticeBanner } from '@/components/NoticeBanner';
import { Player } from '@/components/Player';
import { WatchRecorder } from '@/components/WatchRecorder';
import { requireUser } from '@/lib/auth';
import { toCardData } from '@/lib/card';
import { prisma } from '@/lib/db';
import { buildUpNext, getVideoForWatch } from '@/lib/feed';
import { formatRelative, formatViews } from '@/lib/format';
import { getLibraryFlags } from '@/lib/library';
import { getSettings } from '@/lib/user-context';
import { toggleLikeAction, toggleSubscriptionAction, toggleWatchLaterAction } from '@/lib/actions';
import { HeartHandIcon, SaveIcon, ShareIcon, SubscriptionsIcon } from '@/components/icons';

export const dynamic = 'force-dynamic';

export default async function WatchPage({
  searchParams,
}: {
  searchParams: Promise<{ v?: string; source?: string }>;
}) {
  const user = await requireUser('/watch');
  const sp = await searchParams;
  const youtubeId = sp.v ?? '';
  if (!youtubeId) {
    return (
      <div className="cc-page">
        <div className="cc-empty">
          <h2>No video selected</h2>
          <p><Link href="/" style={{ color: 'var(--cc-accent)' }}>Go back to your feed</Link>.</p>
        </div>
      </div>
    );
  }

  const [video, settingsRow] = await Promise.all([
    getVideoForWatch(youtubeId),
    getSettings(user.id),
  ]);

  if (!video) {
    return (
      <div className="cc-page">
        <NoticeBanner notices={[{
          kind: 'error',
          message: 'That video is not available. It may have been removed, made private, or CalmCove could not reach the YouTube API.',
        }]} />
        <p><Link href="/" style={{ color: 'var(--cc-accent)' }}>Back to your feed</Link></p>
      </div>
    );
  }

  const [upNext, flags, subscription] = await Promise.all([
    buildUpNext(user.id, youtubeId, 10),
    getLibraryFlags(user.id),
    prisma.subscription.findFirst({
      where: { userId: user.id, channel: { youtubeId: video.channel?.youtubeId ?? '' } },
    }),
  ]);

  const views = settingsRow.hideViewCounts ? null : formatViews(video.viewCount === null ? null : Number(video.viewCount));
  const saved = flags.saved.has(youtubeId);
  const liked = flags.liked.has(youtubeId);

  return (
    <div className="cc-watch">
      <WatchRecorder youtubeId={youtubeId} source={sp.source ?? 'direct'} />

      <div style={{ minWidth: 0 }}>
        <Player
          youtubeId={youtubeId}
          title={video.title}
          autoplay={settingsRow.autoplay}
          reminderMinutes={settingsRow.dailyReminderMinutes}
        />

        <div className="cc-channel-row">
          <Link href={`/channel/${video.channel?.youtubeId ?? ''}`} className="cc-card__avatar">
            <ChannelAvatar
              src={video.channel?.thumbnailUrl}
              name={video.channel?.title ?? 'Unknown'}
              size={40}
            />
          </Link>
          <div style={{ minWidth: 0, flex: '1 1 200px' }}>
            <Link href={`/channel/${video.channel?.youtubeId ?? ''}`} style={{ fontWeight: 600, display: 'block' }}>
              {video.channel?.title ?? 'Unknown channel'}
            </Link>
            <span className="cc-field__hint">{video.channel?.youtubeId}</span>
          </div>

          <form action={toggleSubscriptionAction}>
            <input type="hidden" name="channelYoutubeId" value={video.channel?.youtubeId ?? ''} />
            <input type="hidden" name="channelTitle" value={video.channel?.title ?? 'Unknown channel'} />
            <button
              type="submit"
              className={subscription ? 'cc-btn' : 'cc-btn cc-btn--primary'}
              aria-pressed={subscription !== null}
              data-testid="subscribe"
            >
              <SubscriptionsIcon size={18} />
              {subscription ? 'Subscribed' : 'Subscribe'}
            </button>
          </form>

          <form action={toggleLikeAction} style={{ display: 'inline' }}>
            <input type="hidden" name="youtubeId" value={youtubeId} />
            <button type="submit" className="cc-btn" aria-pressed={liked} data-testid="like">
              <HeartHandIcon size={18} /> {liked ? 'Liked' : 'Like'}
            </button>
          </form>

          <form action={toggleWatchLaterAction} style={{ display: 'inline' }}>
            <input type="hidden" name="youtubeId" value={youtubeId} />
            <button type="submit" className="cc-btn" aria-pressed={saved} data-testid="save">
              <SaveIcon size={18} /> {saved ? 'Saved' : 'Save'}
            </button>
          </form>

          <button type="button" className="cc-btn" title="Copy the YouTube link for this video" disabled>
            <ShareIcon size={18} /> Share
          </button>
        </div>

        <p className="cc-field__hint" style={{ marginTop: -4 }}>
          {views ? `${views} · ` : ''}{formatRelative(video.publishedAt)}
          {video.categoryName ? ` · ${video.categoryName}` : ''}
          {video.topic ? ` · topic: ${video.topic}` : ''}
        </p>

        <div className="cc-description">
          {video.description?.trim() ? video.description.slice(0, 1200) : 'No description provided for this video.'}
        </div>

        <Comments youtubeId={youtubeId} enabled={settingsRow.showComments} />
      </div>

      <aside>
        <h2 style={{ fontSize: 16, margin: '0 0 12px' }}>Up next — ranked by calm</h2>
        <div className="cc-upnext" data-testid="up-next">
          {upNext.length === 0 ? (
            <p className="cc-field__hint">Nothing else to suggest right now.</p>
          ) : (
            upNext.map((item) => {
              const c = toCardData(item);
              return (
                <div key={c.youtubeId} className="cc-upnext__item">
                  <Link href={`/watch?v=${c.youtubeId}`} className="cc-thumb" style={{ aspectRatio: '16 / 9' }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={c.thumbnailUrl ?? ''} alt="" loading="lazy" />
                  </Link>
                  <div style={{ minWidth: 0 }}>
                    <Link href={`/watch?v=${c.youtubeId}`} style={{ fontWeight: 500, fontSize: 14, display: 'block' }}>
                      {c.title}
                    </Link>
                    <span className="cc-field__hint">{c.channelTitle}</span>
                    <span className="cc-field__hint" style={{ display: 'block' }}>
                      calm {Math.round(c.calm * 100)}% · {formatRelative(c.publishedAt)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="cc-panel" style={{ marginTop: 20 }}>
          <h3 style={{ margin: '0 0 8px', fontSize: 14 }}>About this recommendation list</h3>
          <p className="cc-field__hint" style={{ margin: 0 }}>
            Up-next is built from the same calm ranking as your feed and never follows YouTube&apos;s
            autoplay chain. Autoplay is {settingsRow.autoplay ? 'on' : 'off'}.
          </p>
        </div>
      </aside>
    </div>
  );
}
