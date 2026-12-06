import Link from 'next/link';
import { FeedGrid } from '@/components/FeedGrid';
import { requireUser } from '@/lib/auth';
import { cardFromVideo } from '@/lib/card-from-video';
import { getLiked } from '@/lib/library';
import { getSettings } from '@/lib/user-context';

export const dynamic = 'force-dynamic';

/**
 * Liked videos. Likes live in the local SQLite database, so this page never
 * calls the YouTube API. Rows are shown with the ordinary video card so the
 * page keeps the same visual language as the feed.
 */
export default async function LikedPage() {
  const user = await requireUser('/feed/liked');
  const [likes, settingsRow] = await Promise.all([
    getLiked(user.id),
    getSettings(user.id),
  ]);

  const cards = likes.map((like) => cardFromVideo(like.video, 'liked'));

  return (
    <div className="cc-page">
      <h1 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 4px' }}>Liked videos</h1>
      <p className="cc-field__hint" style={{ margin: '0 0 20px' }}>
        {cards.length === 0
          ? 'Videos you like are saved here, on this machine only.'
          : `${cards.length} video${cards.length === 1 ? '' : 's'} you liked, most recent first. CalmCove keeps this list locally; it never tells YouTube what you liked.`}
      </p>

      <FeedGrid
        cards={cards}
        settings={{ hideViewCounts: settingsRow.hideViewCounts, hideLikeCounts: settingsRow.hideLikeCounts }}
        flagsFor={() => ({ feedback: [], saved: false, liked: true })}
        emptyTitle="No liked videos yet"
        emptyBody={(
          <>
            <p>
              Press <strong>Like</strong> on any video and it will appear here.
            </p>
            <p style={{ marginTop: 8 }}>
              Likes are one of the signals CalmCove uses to shape your feed — see{' '}
              <Link href="/settings" style={{ color: 'var(--cc-accent)' }}>Settings</Link>.
            </p>
          </>
        )}
      />
    </div>
  );
}
