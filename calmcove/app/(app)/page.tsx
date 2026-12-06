import Link from 'next/link';
import { CaughtUp, FeedGrid } from '@/components/FeedGrid';
import { NoticeBanner } from '@/components/NoticeBanner';
import { requireUser } from '@/lib/auth';
import { toCardData } from '@/lib/card';
import { prisma } from '@/lib/db';
import { buildHomeFeed } from '@/lib/feed';
import { getLibraryFlags, getSubscriptions } from '@/lib/library';
import { getSettings, toCalmSettings } from '@/lib/user-context';
import { SUGGESTED_TOPICS } from '@/lib/youtube/fixtures';

export const dynamic = 'force-dynamic';

const MAX_PAGES = 6;

/** Category chips shown above the feed. "All" clears the filter. */
function chipsFor(interestTopics: string[]): string[] {
  const base = ['All', ...interestTopics];
  for (const t of SUGGESTED_TOPICS) {
    if (base.length >= 9) break;
    if (!base.includes(t)) base.push(t);
  }
  return base;
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ topic?: string; pages?: string }>;
}) {
  const user = await requireUser('/');
  const sp = await searchParams;
  const topic = sp.topic && sp.topic !== 'All' ? sp.topic : undefined;
  const requested = Number(sp.pages ?? '1');
  const pages = Number.isFinite(requested) ? Math.max(1, Math.min(MAX_PAGES, Math.floor(requested))) : 1;

  const [settingsRow, flags, subscriptions] = await Promise.all([
    getSettings(user.id),
    getLibraryFlags(user.id),
    getSubscriptions(user.id),
  ]);

  // Assemble pages 0..pages-1 so "Show more" appends rather than replacing.
  const results = [];
  for (let p = 0; p < pages; p += 1) {
    results.push(await buildHomeFeed(user.id, p, topic));
  }
  const cards = results.flatMap((r) => r.page.items).map(toCardData);
  const last = results[results.length - 1];
  const exhausted = last.page.exhausted;
  const notices = results.flatMap((r) => r.notices);
  const quota = last.quota;

  const interests = await prisma.interest.findMany({
    where: { userId: user.id }, orderBy: { weight: 'desc' },
  });
  const chips = chipsFor(interests.map((i) => i.topic));

  const calm = toCalmSettings(settingsRow);
  const moreHref = `/?${new URLSearchParams({
    ...(topic ? { topic } : {}),
    pages: String(Math.min(MAX_PAGES, pages + 1)),
  }).toString()}`;

  return (
    <div className="cc-page">
      <nav className="cc-chips" aria-label="Topics">
        {chips.map((chip) => {
          const active = chip === 'All' ? !topic : chip === topic;
          return (
            <Link
              key={chip}
              href={chip === 'All' ? '/' : `/?topic=${encodeURIComponent(chip)}`}
              className="cc-chip"
              aria-pressed={active}
              data-testid={`chip-${chip}`}
            >
              {chip}
            </Link>
          );
        })}
      </nav>

      <NoticeBanner notices={notices} />

      <div style={{ marginBottom: 16, fontSize: 13, color: 'var(--cc-text-secondary)' }} data-testid="feed-summary">
        {topic ? <>Showing <strong>{topic}</strong>. </> : null}
        Ranked by calm, not by watch time. Strictness: <strong>{calm.strictness}</strong>.
        {quota ? <> YouTube API quota used today: {quota.used}/{quota.limit} units.</> : null}
        {subscriptions.length === 0 ? <> Subscribe to channels to fill this feed. </> : null}
      </div>

      <FeedGrid
        cards={cards}
        settings={{ hideViewCounts: settingsRow.hideViewCounts, hideLikeCounts: settingsRow.hideLikeCounts }}
        flagsFor={(card) => ({
          feedback: flags.feedback.get(card.youtubeId) ?? [],
          saved: flags.saved.has(card.youtubeId),
          liked: flags.liked.has(card.youtubeId),
        })}
        emptyTitle="Nothing to show yet"
        emptyBody={(
          <>
            <p>
              CalmCove builds your feed from your subscriptions, your interest topics and YouTube&apos;s
              category charts — never from autoplay chains.
            </p>
            <p style={{ marginTop: 8 }}>
              Add a few interests in <Link href="/settings" style={{ color: 'var(--cc-accent)' }}>Settings</Link>,
              or subscribe to a channel from any video page.
            </p>
          </>
        )}
      />

      {cards.length > 0 ? (
        <div style={{ marginTop: 32, textAlign: 'center' }}>
          {exhausted ? (
            <CaughtUp />
          ) : (
            <Link href={moreHref} className="cc-btn" data-testid="show-more">
              Show more
            </Link>
          )}
        </div>
      ) : null}
    </div>
  );
}
