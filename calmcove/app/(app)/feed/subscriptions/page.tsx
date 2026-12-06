import Link from 'next/link';
import { CaughtUp, FeedGrid } from '@/components/FeedGrid';
import { NoticeBanner } from '@/components/NoticeBanner';
import { requireUser } from '@/lib/auth';
import { toCardData } from '@/lib/card';
import { buildSubscriptionsFeed, PAGE_SIZE } from '@/lib/feed';
import { initials } from '@/lib/format';
import { getLibraryFlags, getSubscriptions } from '@/lib/library';
import { getSettings } from '@/lib/user-context';
import { toggleSubscriptionAction } from '@/lib/actions';
import { InfoIcon } from '@/components/icons';

export const dynamic = 'force-dynamic';

const MAX_PAGES = 5;

export default async function SubscriptionsPage({
  searchParams,
}: {
  searchParams: Promise<{ pages?: string }>;
}) {
  const user = await requireUser('/feed/subscriptions');
  const sp = await searchParams;
  const requested = Number(sp.pages ?? '1');
  const pages = Number.isFinite(requested) ? Math.max(1, Math.min(MAX_PAGES, Math.floor(requested))) : 1;

  const [subscriptions, settingsRow, flags] = await Promise.all([
    getSubscriptions(user.id),
    getSettings(user.id),
    getLibraryFlags(user.id),
  ]);

  // Assemble pages 0..pages-1 so "Show more" appends instead of replacing.
  const results = [];
  for (let p = 0; p < pages; p += 1) {
     
    results.push(await buildSubscriptionsFeed(user.id, p));
  }
  const cards = results.flatMap((r) => r.page.items).map(toCardData);
  const last = results[results.length - 1];
  const notices = results.flatMap((r) => r.notices);
  const moreHref = `/feed/subscriptions?pages=${Math.min(MAX_PAGES, pages + 1)}`;

  return (
    <div className="cc-page">
      <h1 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 4px' }}>Subscriptions</h1>
      <p className="cc-field__hint" style={{ margin: '0 0 20px' }}>
        Uploads from the channels you follow, ranked by calm. CalmCove checks each channel&apos;s
        uploads playlist, so this stays cheap and there is no algorithmic &ldquo;for you&rdquo; layer.
      </p>

      <NoticeBanner notices={notices} />

      <div className="cc-panel" style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 15, margin: '0 0 10px' }}>
          Your channels ({subscriptions.length})
        </h2>
        {subscriptions.length === 0 ? (
          <p className="cc-field__hint" style={{ margin: 0 }}>
            You are not subscribed to anything yet. Open any video and press{' '}
            <strong>Subscribe</strong>, or start from a channel page.
          </p>
        ) : (
          <div className="cc-sublist">
            {subscriptions.map((sub) => (
              <div key={sub.id} style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <Link
                  href={`/channel/${sub.channel.youtubeId}`}
                  className="cc-card__avatar"
                  style={{ width: 32, height: 32, fontSize: 13 }}
                  aria-hidden="true"
                  tabIndex={-1}
                >
                  {initials(sub.channel.title)}
                </Link>
                <div style={{ minWidth: 0, flex: '1 1 auto' }}>
                  <Link
                    href={`/channel/${sub.channel.youtubeId}`}
                    style={{ fontWeight: 500, fontSize: 13, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                    title={sub.channel.title}
                  >
                    {sub.channel.title}
                  </Link>
                  <span className="cc-field__hint">{sub.channel.topic ?? 'no topic label'}</span>
                </div>
                <form action={toggleSubscriptionAction}>
                  <input type="hidden" name="channelYoutubeId" value={sub.channel.youtubeId} />
                  <input type="hidden" name="channelTitle" value={sub.channel.title} />
                  <button
                    type="submit"
                    className="cc-pill"
                    aria-pressed="true"
                    title={`Unsubscribe from ${sub.channel.title}`}
                    aria-label={`Unsubscribe from ${sub.channel.title}`}
                  >
                    Unsubscribe
                  </button>
                </form>
              </div>
            ))}
          </div>
        )}
      </div>

      <FeedGrid
        cards={cards}
        settings={{ hideViewCounts: settingsRow.hideViewCounts, hideLikeCounts: settingsRow.hideLikeCounts }}
        flagsFor={(card) => ({
          feedback: flags.feedback.get(card.youtubeId) ?? [],
          saved: flags.saved.has(card.youtubeId),
          liked: flags.liked.has(card.youtubeId),
        })}
        emptyTitle="Nothing from your subscriptions yet"
        emptyBody={(
          <>
            <p>
              {subscriptions.length === 0
                ? 'Subscribe to a channel and its newest uploads will appear here.'
                : 'CalmCove could not find recent uploads from the channels you follow.'}
            </p>
            <p style={{ marginTop: 8 }}>
              <Link href="/" style={{ color: 'var(--cc-accent)' }}>Back to your home feed</Link>
              {' · '}
              <Link href="/settings" style={{ color: 'var(--cc-accent)' }}>Manage interests</Link>
            </p>
          </>
        )}
      />

      {cards.length > 0 ? (
        <div style={{ marginTop: 32, textAlign: 'center' }}>
          {last.page.exhausted ? (
            <CaughtUp />
          ) : (
            <Link href={moreHref} className="cc-btn" data-testid="show-more">
              Show more
            </Link>
          )}
        </div>
      ) : null}

      <p className="cc-field__hint" style={{ marginTop: 24, display: 'flex', gap: 6, alignItems: 'center' }}>
        <InfoIcon size={14} /> Each page holds up to {PAGE_SIZE} videos, capped at {MAX_PAGES} pages so the
        list always ends.
      </p>
    </div>
  );
}
