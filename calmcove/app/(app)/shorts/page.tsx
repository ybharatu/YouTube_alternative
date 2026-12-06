import Link from 'next/link';
import { NoticeBanner } from '@/components/NoticeBanner';
import { requireUser } from '@/lib/auth';
import { toCardData } from '@/lib/card';
import { buildShortsFeed } from '@/lib/feed';
import { formatDuration } from '@/lib/format';
import { SHORT_MAX_SECONDS } from '@/lib/video-kind';
import { PlayIcon, ShortsIcon } from '@/components/icons';

export const dynamic = 'force-dynamic';

/**
 * Shorts. CalmCove renders one vertical, snap-scrolling column instead of
 * YouTube's swipe player: each frame links out to the ordinary watch page, so
 * there is no infinite swipe loop and no autoplay.
 *
 * A candidate whose duration is known to exceed the Shorts bound is labelled as
 * a regular video rather than being dressed up as a Short.
 */
export default async function ShortsPage() {
  const user = await requireUser('/shorts');
  const result = await buildShortsFeed(user.id, 0);

  // The feed already returns only videos whose length is known and within the
  // Shorts bound, so no client-side split is needed.
  const shorts = result.page.items.map(toCardData);

  return (
    <div className="cc-page">
      <h1 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 4px' }}>Shorts</h1>
      <p className="cc-field__hint" style={{ margin: '0 0 16px', maxWidth: 640 }}>
        Short videos (up to {SHORT_MAX_SECONDS} seconds) from your subscriptions, your interest
        topics and YouTube&apos;s charts. Nothing starts playing on its own, nothing loops, and every
        frame opens the normal watch page. Longer videos are kept on the main feed.
      </p>

      <NoticeBanner notices={result.notices} />

      {shorts.length === 0 ? (
        <div className="cc-empty" data-testid="shorts-empty">
          <ShortsIcon size={32} />
          <h2 style={{ fontSize: 18, margin: '8px 0' }}>No short videos right now</h2>
          <p style={{ margin: 0 }}>
            CalmCove looks for videos up to {SHORT_MAX_SECONDS} seconds from your subscriptions,
            interest topics and the category charts. Nothing in that pool qualifies yet — searching
            for a topic also gives it more to work with.{' '}
            <Link href="/" style={{ color: 'var(--cc-accent)' }}>Back to your feed</Link>.
          </p>
        </div>
      ) : (
        <>
          <div
            className="cc-shorts-scroll"
            data-testid="shorts-column"
            tabIndex={0}
            role="region"
            aria-label="Vertical list of short videos, scrollable"
          >
            {shorts.map((card) => (
              <article
                key={card.youtubeId}
                className="cc-shorts__frame"
                data-testid="short-frame"
                data-youtube-id={card.youtubeId}
              >
                <Link href={`/watch?v=${card.youtubeId}&source=shorts`} aria-label={card.title} className="cc-shorts__link">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={card.thumbnailUrl ?? ''} alt="" loading="lazy" />
                  <span className="cc-shorts__play" aria-hidden="true"><PlayIcon size={26} /></span>
                  <span className="cc-shorts__meta">
                    <strong className="cc-shorts__title">{card.title}</strong>
                    <span className="cc-field__hint" style={{ color: '#e8f1ef' }}>
                      {card.channelTitle} · {formatDuration(card.durationSeconds)}
                    </span>
                  </span>
                </Link>
              </article>
            ))}
          </div>

        </>
      )}
    </div>
  );
}
