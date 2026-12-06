import Link from 'next/link';
import { NoticeBanner } from '@/components/NoticeBanner';
import { ShowMoreLink } from '@/components/ShowMoreLink';
import { requireUser } from '@/lib/auth';
import { toCardData } from '@/lib/card';
import { buildShortsFeedPages } from '@/lib/feed';
import { formatDuration } from '@/lib/format';
import { SHORT_MAX_SECONDS } from '@/lib/video-kind';
import { getShortsRotation, setShortsRotation } from '@/lib/library';
import { PlayIcon, ShortsIcon } from '@/components/icons';

export const dynamic = 'force-dynamic';

/** Bounded so the column always ends rather than scrolling forever. */
const MAX_PAGES = 6;

/**
 * Shorts. CalmCove renders one vertical, snap-scrolling column instead of
 * YouTube's swipe player: each frame links out to the ordinary watch page, so
 * there is no infinite swipe loop and no autoplay.
 *
 * A candidate whose duration is known to exceed the Shorts bound is labelled as
 * a regular video rather than being dressed up as a Short.
 */
export default async function ShortsPage({
  searchParams,
}: {
  searchParams: Promise<{ pages?: string }>;
}) {
  const user = await requireUser('/shorts');
  const sp = await searchParams;
  const requested = Number(sp.pages ?? '1');
  const pages = Number.isFinite(requested) ? Math.max(1, Math.min(MAX_PAGES, Math.floor(requested))) : 1;

  // One gathering pass, then pages 0..pages-1 concatenated, so "Show more"
  // appends instead of replacing. The window starts at the stored rotation, so
  // each visit shows different shorts rather than the same first dozen.
  const rotation = await getShortsRotation(user.id);
  const { pages: builtPages, notices, totalBlocks, rankedTotal } = await buildShortsFeedPages(
    user.id, pages, rotation,
  );
  // Advance for next time. Wrapping means the rotation is always valid.
  await setShortsRotation(user.id, (rotation + 1) % totalBlocks);

  // The feed already returns only videos whose length is known and within the
  // Shorts bound, so no client-side split is needed.
  const rankedItems = builtPages.flatMap((p) => p.items);
  const shorts = rankedItems.map(toCardData);

  /*
   * The full-screen player is handed the exact window it is paging through.
   *
   * It used to rebuild the window from the stored rotation, which was not stable:
   * the candidate pool changes as videos are cached, so the same URL could render
   * position 1 and position 12 on different requests — the Next button then
   * pointed at a video that was no longer in the window, and the counter was
   * wrong. Twelve ids in a query string is inelegant but it is deterministic.
   */
  const windowParam = rankedItems.map((item) => item.video.youtubeId).join(',');
  const caughtUp = pages >= totalBlocks;
  const moreHref = `/shorts?pages=${Math.min(MAX_PAGES, pages + 1)}`;

  return (
    <div className="cc-page">
      <h1 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 4px' }}>Shorts</h1>
      <p className="cc-field__hint" style={{ margin: '0 0 16px', maxWidth: 640 }}>
        Short videos (up to {SHORT_MAX_SECONDS} seconds) from your subscriptions, your interest
        topics and YouTube&apos;s charts. Nothing starts playing on its own, nothing loops, and every
        frame opens the normal watch page. Longer videos are kept on the main feed.
      </p>

      <NoticeBanner notices={notices} />

      {shorts.length > 0 ? (
        <div
          style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', margin: '0 0 14px' }}
        >
          <p className="cc-field__hint" style={{ margin: 0 }} data-testid="shorts-count">
            Showing {shorts.length} of {rankedTotal} short{rankedTotal === 1 ? '' : 's'}
            {caughtUp ? ' — that is everything CalmCove has.' : ' · refresh for different ones.'}
          </p>
          {!caughtUp ? (
            <ShowMoreLink href={moreHref} label="Show more shorts" testId="shorts-show-more-top" />
          ) : null}
        </div>
      ) : null}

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
            {shorts.map((card, index) => (
              <article
                key={card.youtubeId}
                className="cc-shorts__frame"
                data-testid="short-frame"
                data-youtube-id={card.youtubeId}
              >
                <Link
                  href={`/shorts/${card.youtubeId}?win=${windowParam}`}
                  data-index={index}
                  aria-label={`Play ${card.title}`}
                  className="cc-shorts__link"
                >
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

            {/*
              The column contains its own scroll (overscroll-behavior-y: contain),
              so a control placed *below* it in the page flow can never be reached
              by scrolling through the shorts. This one is inside the scroll area.
            */}
            <div className="cc-shorts__more">
              {caughtUp ? (
                <p className="cc-field__hint" style={{ margin: 0 }} data-testid="shorts-caught-up">
                  You have seen every short in this pass. Refresh for a different starting point,
                  or search for another topic to bring in more.
                </p>
              ) : (
                <>
                  <ShowMoreLink href={moreHref} label="Show more shorts" testId="shorts-show-more" />
                  <p className="cc-field__hint" style={{ margin: '10px 0 0' }}>
                    {shorts.length} shown so far.
                  </p>
                </>
              )}
            </div>
          </div>

        </>
      )}
    </div>
  );
}
