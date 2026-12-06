import Link from 'next/link';
import { FeedGrid } from '@/components/FeedGrid';
import { requireUser } from '@/lib/auth';
import { cardFromVideo } from '@/lib/card-from-video';
import { getWatchLater } from '@/lib/library';
import { getSettings } from '@/lib/user-context';

export const dynamic = 'force-dynamic';

/**
 * Watch later — the destination for the Save button.
 *
 * Saved rows live in the local `WatchLaterItem` table, so this page never calls
 * the YouTube API and works offline. Pressing Save again on a card removes it.
 */
export default async function WatchLaterPage() {
  const user = await requireUser('/feed/watch-later');
  const [saved, settingsRow] = await Promise.all([
    getWatchLater(user.id),
    getSettings(user.id),
  ]);

  const cards = saved.map((item) => cardFromVideo(item.video, 'watch-later'));

  return (
    <div className="cc-page">
      <h1 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 4px' }}>Watch later</h1>
      <p className="cc-field__hint" style={{ margin: '0 0 20px' }}>
        {cards.length === 0
          ? 'Videos you save are kept here, on this machine only.'
          : `${cards.length} saved video${cards.length === 1 ? '' : 's'}, most recent first. Saved is a local list — CalmCove never tells YouTube what you save, and nothing here is downloaded.`}
      </p>

      <FeedGrid
        cards={cards}
        settings={{ hideViewCounts: settingsRow.hideViewCounts, hideLikeCounts: settingsRow.hideLikeCounts }}
        flagsFor={() => ({ feedback: [], saved: true, liked: false })}
        emptyTitle="Nothing saved yet"
        emptyBody={(
          <>
            <p>
              Press <strong>Save</strong> on any video card and it will appear here.
            </p>
            <p style={{ marginTop: 8 }}>
              <Link href="/" style={{ color: 'var(--cc-accent)' }}>Back to your feed</Link>
              {' · '}
              <Link href="/playlists" style={{ color: 'var(--cc-accent)' }}>Your playlists</Link>
            </p>
          </>
        )}
      />
    </div>
  );
}
