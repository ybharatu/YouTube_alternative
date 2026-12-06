import Link from 'next/link';
import { NoticeBanner } from '@/components/NoticeBanner';
import { requireUser } from '@/lib/auth';
import { formatDuration, formatRelative } from '@/lib/format';
import { getPlaylist } from '@/lib/library';
import { removeFromPlaylistAction } from '@/lib/actions';
import { CloseIcon, PlayIcon, PlaylistIcon } from '@/components/icons';

export const dynamic = 'force-dynamic';

/**
 * One playlist. `getPlaylist` filters by `{ id, userId }`, so an id that belongs
 * to another account returns null here exactly like an id that does not exist —
 * ownership is enforced in the query, never by trusting the URL.
 */
export default async function PlaylistPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/playlist/${id}`);
  const playlist = await getPlaylist(user.id, id);

  if (!playlist) {
    return (
      <div className="cc-page cc-page--narrow">
        <NoticeBanner notices={[{
          kind: 'info',
          message: 'That playlist does not exist, or it belongs to another account. CalmCove will not show another user\u2019s playlist.',
        }]} />
        <div className="cc-empty" data-testid="playlist-missing">
          <h1 style={{ fontSize: 20, margin: '0 0 8px' }}>Playlist not found</h1>
          <p style={{ margin: 0 }}>
            <Link href="/playlists" style={{ color: 'var(--cc-accent)' }}>Back to your playlists</Link>.
          </p>
        </div>
      </div>
    );
  }

  const first = playlist.items[0]?.video;

  return (
    <div className="cc-page cc-page--narrow">
      <p className="cc-field__hint" style={{ margin: '0 0 8px' }}>
        <Link href="/playlists" style={{ color: 'var(--cc-accent)' }}>Playlists</Link> / {playlist.name}
      </p>

      <div className="cc-panel" style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 6px' }}>{playlist.name}</h1>
        {playlist.description ? (
          <p className="cc-card__meta" style={{ margin: '0 0 6px' }}>{playlist.description}</p>
        ) : null}
        <p className="cc-card__meta" style={{ margin: '0 0 12px' }}>
          {playlist.items.length} video{playlist.items.length === 1 ? '' : 's'}
          {' · created '}{formatRelative(playlist.createdAt)}
        </p>
        {first ? (
          <Link href={`/watch?v=${first.youtubeId}&source=playlist`} className="cc-btn cc-btn--primary" data-testid="play-all">
            <PlayIcon size={18} /> Play all
          </Link>
        ) : (
          <button
            type="button"
            className="cc-btn"
            disabled
            title="This playlist has no videos yet, so there is nothing to play."
          >
            <PlayIcon size={18} /> Play all
          </button>
        )}
      </div>

      {playlist.items.length === 0 ? (
        <div className="cc-empty" data-testid="playlist-empty">
          <PlaylistIcon size={32} />
          <h2 style={{ fontSize: 18, margin: '8px 0' }}>This playlist is empty</h2>
          <p style={{ margin: 0 }}>
            Add videos from the watch page. CalmCove only ever appends to the end — it will not
            reorder a list you built.
          </p>
        </div>
      ) : (
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 12 }} data-testid="playlist-items">
          {playlist.items.map((item, index) => (
            <li
              key={item.id}
              style={{ display: 'grid', gridTemplateColumns: '28px 140px minmax(0, 1fr) auto', gap: 12, alignItems: 'start' }}
            >
              <span className="cc-field__hint" style={{ paddingTop: 6, textAlign: 'right' }}>{index + 1}</span>
              <Link href={`/watch?v=${item.video.youtubeId}&source=playlist`} className="cc-thumb" style={{ aspectRatio: '16 / 9' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.video.thumbnailUrl ?? ''} alt="" loading="lazy" />
              </Link>
              <div style={{ minWidth: 0 }}>
                <Link
                  href={`/watch?v=${item.video.youtubeId}&source=playlist`}
                  style={{ fontWeight: 500, display: 'block' }}
                >
                  {item.video.title}
                </Link>
                <span className="cc-field__hint" style={{ display: 'block' }}>
                  <Link href={`/channel/${item.video.channel?.youtubeId ?? ''}`}>
                    {item.video.channel?.title ?? 'Unknown channel'}
                  </Link>
                </span>
                <span className="cc-field__hint">
                  {formatDuration(item.video.durationSeconds) ?? 'duration unknown'}
                  {' · added '}{formatRelative(item.addedAt)}
                </span>
              </div>
              <form action={removeFromPlaylistAction}>
                <input type="hidden" name="itemId" value={item.id} />
                <button
                  type="submit"
                  className="cc-icon-btn"
                  aria-label={`Remove ${item.video.title} from ${playlist.name}`}
                  title="Remove from this playlist"
                  data-testid="remove-playlist-item"
                >
                  <CloseIcon size={18} />
                </button>
              </form>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
