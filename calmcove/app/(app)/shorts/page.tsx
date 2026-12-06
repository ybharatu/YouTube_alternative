import Link from 'next/link';
import { NoticeBanner } from '@/components/NoticeBanner';
import { requireUser } from '@/lib/auth';
import { toCardData } from '@/lib/card';
import { buildShortsFeed } from '@/lib/feed';
import { formatDuration, formatRelative, initials } from '@/lib/format';
import { getSettings } from '@/lib/user-context';
import { PlayIcon, ShortsIcon } from '@/components/icons';

export const dynamic = 'force-dynamic';

/** CalmCove treats anything at or under this as a Short. */
const SHORT_MAX_SECONDS = 60;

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
  const [result, settingsRow] = await Promise.all([
    buildShortsFeed(user.id, 0),
    getSettings(user.id),
  ]);

  const cards = result.page.items.map(toCardData);
  const shorts = cards.filter((c) => c.durationSeconds !== null && c.durationSeconds <= SHORT_MAX_SECONDS);
  const notShorts = cards.filter((c) => c.durationSeconds === null || c.durationSeconds > SHORT_MAX_SECONDS);

  return (
    <div className="cc-page">
      <h1 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 4px' }}>Shorts</h1>
      <p className="cc-field__hint" style={{ margin: '0 0 16px', maxWidth: 620 }}>
        A vertical column you scroll yourself. Nothing starts playing on its own, nothing loops, and
        every frame opens the normal watch page.
      </p>

      <NoticeBanner notices={result.notices} />

      {cards.length === 0 ? (
        <div className="cc-empty" data-testid="shorts-empty">
          <ShortsIcon size={32} />
          <h2 style={{ fontSize: 18, margin: '8px 0' }}>No short videos right now</h2>
          <p style={{ margin: 0 }}>
            CalmCove found nothing in its pool that qualifies as a Short.{' '}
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

          {notShorts.length > 0 ? (
            <section style={{ marginTop: 32 }} data-testid="shorts-not-short">
              <h2 style={{ fontSize: 16, margin: '0 0 4px' }}>Not actually Shorts</h2>
              <p className="cc-field__hint" style={{ margin: '0 0 12px', maxWidth: 620 }}>
                CalmCove pulled these from the same pool, but they are longer than {SHORT_MAX_SECONDS} seconds
                {settingsRow.hideViewCounts ? '' : ' or their length is unknown'}. They are listed as ordinary
                videos instead of pretending to be vertical Shorts.
              </p>
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
                {notShorts.map((card) => (
                  <li key={card.youtubeId} style={{ display: 'grid', gridTemplateColumns: '128px minmax(0, 1fr)', gap: 12 }}>
                    <Link href={`/watch?v=${card.youtubeId}&source=shorts`} className="cc-thumb" style={{ aspectRatio: '16 / 9' }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={card.thumbnailUrl ?? ''} alt="" loading="lazy" />
                    </Link>
                    <div style={{ minWidth: 0 }}>
                      <Link href={`/watch?v=${card.youtubeId}&source=shorts`} style={{ fontWeight: 500, display: 'block' }}>
                        {card.title}
                      </Link>
                      <span className="cc-field__hint" style={{ display: 'block' }}>
                        {card.channelTitle} · {formatDuration(card.durationSeconds) ?? 'length unknown'}
                        {' · '}{formatRelative(card.publishedAt)}
                      </span>
                      <span className="cc-field__hint" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {initials(card.channelTitle)}
                        <span className="cc-chip" aria-hidden="true" style={{ height: 22, fontSize: 11 }}>
                          {card.durationSeconds !== null && card.durationSeconds > SHORT_MAX_SECONDS
                            ? `${formatDuration(card.durationSeconds)} — not a Short`
                            : 'length unknown — not a Short'}
                        </span>
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
