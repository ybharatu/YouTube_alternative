import { ShowMoreLink } from '@/components/ShowMoreLink';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CaughtUp, FeedGrid } from '@/components/FeedGrid';
import { NoticeBanner } from '@/components/NoticeBanner';
import { requireUser } from '@/lib/auth';
import { toCardData } from '@/lib/card';
import { prisma } from '@/lib/db';
import { buildChannelFeedPages, CHANNEL_PAGE_SIZE } from '@/lib/feed';
import { formatDuration, formatRelative, initials } from '@/lib/format';
import { getLibraryFlags, getSubscriptionState } from '@/lib/library';
import { getSettings } from '@/lib/user-context';
import { toggleSubscriptionAction } from '@/lib/actions';
import { ShortsIcon, SubscriptionsIcon } from '@/components/icons';

export const dynamic = 'force-dynamic';

/**
 * Browsing a channel is deliberately open-ended: five more per click, up to 20
 * pages. Each YouTube call returns 50 uploads for one quota unit, so this is
 * cheap even at the limit.
 */
const MAX_PAGES = 20;
/** CalmCove treats anything at or under this as a Short. */
const SHORT_MAX_SECONDS = 60;

type Tab = 'videos' | 'shorts' | 'about';
const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'videos', label: 'Videos' },
  { id: 'shorts', label: 'Shorts' },
  { id: 'about', label: 'About' },
];

export default async function ChannelPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string; tab?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const tab: Tab = TABS.some((t) => t.id === sp.tab) ? (sp.tab as Tab) : 'videos';
  const requested = Number(sp.page ?? '1');
  const pages = Number.isFinite(requested) ? Math.max(1, Math.min(MAX_PAGES, Math.floor(requested))) : 1;

  const user = await requireUser(`/channel/${id}`);

  // One gathering pass, then pages 0..pages-1 concatenated, so "show more"
  // appends rather than replacing — and does not re-hit the API.
  const { pages: builtPages, notices } = await buildChannelFeedPages(user.id, id, pages);

  const channel = await prisma.youTubeChannel.findUnique({ where: { youtubeId: id } });
  if (!channel) notFound();

  const [subscribed, settingsRow, flags, shorts] = await Promise.all([
    getSubscriptionState(user.id, id),
    getSettings(user.id),
    getLibraryFlags(user.id),
    prisma.video.findMany({
      where: { channelId: channel.id, durationSeconds: { gt: 0, lte: SHORT_MAX_SECONDS } },
      orderBy: { publishedAt: 'desc' },
      take: 24,
    }),
  ]);

  const cards = builtPages.flatMap((p) => p.items).map(toCardData);
  const last = builtPages[builtPages.length - 1];
  const moreHref = `/channel/${id}?tab=videos&page=${Math.min(MAX_PAGES, pages + 1)}`;
  const tabs = TABS.map((t) => ({ ...t, href: `/channel/${id}?tab=${t.id}` }));

  return (
    <div className="cc-page">
      <div className="cc-banner" aria-hidden="true" />

      <div className="cc-channel-head">
        <span className="cc-card__avatar" style={{ width: 96, height: 96, fontSize: 34 }} aria-hidden="true">
          {initials(channel.title)}
        </span>
        <div style={{ minWidth: 0, flex: '1 1 260px' }}>
          <h1 style={{ fontSize: 24, fontWeight: 700, margin: '0 0 2px' }}>{channel.title}</h1>
          <p className="cc-field__hint" style={{ margin: 0 }}>
            {channel.youtubeId}
            {' · topic: '}{channel.topic ?? 'unlabelled'}
            {' · '}uploads from YouTube Data API v3
          </p>
        </div>

        {id ? (
          <form action={toggleSubscriptionAction}>
            <input type="hidden" name="channelYoutubeId" value={channel.youtubeId} />
            <input type="hidden" name="channelTitle" value={channel.title} />
            <button
              type="submit"
              className={subscribed ? 'cc-btn' : 'cc-btn cc-btn--primary'}
              aria-pressed={subscribed}
              data-testid="subscribe"
            >
              <SubscriptionsIcon size={18} />
              {subscribed ? 'Subscribed' : 'Subscribe'}
            </button>
            <span className="cc-field__hint" style={{ display: 'block', marginTop: 6, textAlign: 'right' }}>
              {subscribed
                ? 'Your feed includes this channel. Press again to unsubscribe.'
                : 'Adds this channel\u2019s uploads to your subscriptions feed.'}
            </span>
          </form>
        ) : null}
      </div>

      <div className="cc-tabs" role="tablist" aria-label={`${channel.title} sections`}>
        {tabs.map((t) => (
          <Link
            key={t.id}
            href={t.href}
            className="cc-tab"
            role="tab"
            aria-selected={t.id === tab}
            data-testid={`channel-tab-${t.id}`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {tab === 'videos' ? (
        <>
          <NoticeBanner notices={notices} />
          <FeedGrid
            cards={cards}
            settings={{ hideViewCounts: settingsRow.hideViewCounts, hideLikeCounts: settingsRow.hideLikeCounts }}
            flagsFor={(card) => ({
              feedback: flags.feedback.get(card.youtubeId) ?? [],
              saved: flags.saved.has(card.youtubeId),
              liked: flags.liked.has(card.youtubeId),
            })}
            emptyTitle={`No videos from ${channel.title}`}
            emptyBody={(
              <p>
                CalmCove could not find recent uploads for this channel. It may have none, or the
                YouTube API may be unavailable right now.
              </p>
            )}
          />
          {cards.length > 0 ? (
            <div style={{ marginTop: 32, textAlign: 'center' }}>
              {last.exhausted || pages >= MAX_PAGES ? (
                <CaughtUp />
              ) : (
                <ShowMoreLink href={moreHref} label={`Show ${CHANNEL_PAGE_SIZE} more`} />
              )}
            </div>
          ) : null}
        </>
      ) : null}

      {tab === 'shorts' ? (
        <section data-testid="channel-shorts">
          <p className="cc-field__hint" style={{ marginTop: 0 }}>
            CalmCove does not have a scrolling Shorts player inside the channel page. Every Short
            this channel has cached is listed below and opens on the normal watch page — vertical
            video, full controls, no swipe loop.
          </p>
          {shorts.length === 0 ? (
            <div className="cc-empty">
              <h2 style={{ fontSize: 18, margin: '0 0 8px' }}>No Shorts cached for this channel</h2>
              <p style={{ margin: 0 }}>
                CalmCove only lists videos it has actually seen, and only those of {SHORT_MAX_SECONDS}
                {' '}seconds or less.
              </p>
            </div>
          ) : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 12 }}>
              {shorts.map((video) => (
                <li key={video.id} style={{ display: 'grid', gridTemplateColumns: '120px minmax(0, 1fr)', gap: 12 }}>
                  <Link href={`/watch?v=${video.youtubeId}`} className="cc-thumb" style={{ aspectRatio: '9 / 16' }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={video.thumbnailUrl ?? ''} alt="" loading="lazy" />
                  </Link>
                  <div style={{ minWidth: 0 }}>
                    <Link href={`/watch?v=${video.youtubeId}`} style={{ fontWeight: 500, display: 'block' }}>
                      {video.title}
                    </Link>
                    <span className="cc-field__hint" style={{ display: 'block' }}>
                      <ShortsIcon size={12} /> {formatDuration(video.durationSeconds)} ·{' '}
                      {formatRelative(video.publishedAt)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {tab === 'about' ? (
        <section className="cc-panel" data-testid="channel-about" style={{ maxWidth: 720 }}>
          <h2 style={{ fontSize: 16, margin: '0 0 10px' }}>About {channel.title}</h2>
          <dl style={{ display: 'grid', gridTemplateColumns: '160px minmax(0, 1fr)', gap: '8px 16px', margin: 0, fontSize: 14 }}>
            <dt className="cc-field__hint">Channel id</dt>
            <dd style={{ margin: 0 }}>{channel.youtubeId}</dd>
            <dt className="cc-field__hint">Topic label</dt>
            <dd style={{ margin: 0 }}>{channel.topic ?? 'CalmCove has not labelled this channel'}</dd>
            <dt className="cc-field__hint">Description</dt>
            <dd style={{ margin: 0 }}>
              {channel.description?.trim() || 'YouTube did not return a description for this channel.'}
            </dd>
            <dt className="cc-field__hint">Metadata cached</dt>
            <dd style={{ margin: 0 }}>{formatRelative(channel.cachedAt)}</dd>
          </dl>
          <p className="cc-field__hint" style={{ margin: '14px 0 0' }}>
            CalmCove stores only this public metadata plus your own subscription flag. There are no
            follower counts, comment walls or channel trailers here.
          </p>
        </section>
      ) : null}
    </div>
  );
}
