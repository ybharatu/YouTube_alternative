import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { formatRelative } from '@/lib/format';
import { getPlaylists } from '@/lib/library';
import { createPlaylistAction, deletePlaylistAction } from '@/lib/actions';
import { PlaylistIcon } from '@/components/icons';

export const dynamic = 'force-dynamic';

export default async function PlaylistsPage() {
  const user = await requireUser('/playlists');
  const playlists = await getPlaylists(user.id);

  return (
    <div className="cc-page cc-page--narrow">
      <h1 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 4px' }}>Playlists</h1>
      <p className="cc-field__hint" style={{ margin: '0 0 20px' }}>
        Playlists are ordered, local and yours. CalmCove never reorders them and never adds anything
        to them on your behalf.
      </p>

      <form action={createPlaylistAction} className="cc-panel" style={{ marginBottom: 28 }}>
        <h2 style={{ fontSize: 15, margin: '0 0 12px' }}>New playlist</h2>
        <div className="cc-field">
          <label htmlFor="playlist-name">Name</label>
          <input
            id="playlist-name"
            name="name"
            type="text"
            required
            maxLength={60}
            placeholder="Evening wind-down"
            data-testid="playlist-name"
          />
          <span className="cc-field__hint">Up to 60 characters. Shown exactly as you type it.</span>
        </div>
        <div className="cc-field">
          <label htmlFor="playlist-description">Description (optional)</label>
          <input
            id="playlist-description"
            name="description"
            type="text"
            maxLength={200}
            placeholder="What belongs in this list?"
          />
        </div>
        <button type="submit" className="cc-btn cc-btn--primary" data-testid="create-playlist">
          Create playlist
        </button>
      </form>

      {playlists.length === 0 ? (
        <div className="cc-empty" data-testid="playlists-empty">
          <h2 style={{ fontSize: 18, margin: '0 0 8px' }}>No playlists yet</h2>
          <p style={{ margin: 0 }}>
            Create one above, then add videos from the watch page.
          </p>
        </div>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 16 }}>
          {playlists.map((playlist) => {
            const first = playlist.items[0]?.video;
            return (
              <li key={playlist.id} className="cc-panel" data-testid="playlist-row">
                <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                  <Link
                    href={`/playlist/${playlist.id}`}
                    className="cc-thumb"
                    style={{ width: 160, flex: 'none', aspectRatio: '16 / 9' }}
                    aria-label={playlist.name}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={first?.thumbnailUrl ?? ''} alt="" loading="lazy" />
                  </Link>

                  <div style={{ minWidth: 0, flex: '1 1 200px' }}>
                    <h2 style={{ fontSize: 16, margin: '0 0 4px' }}>
                      <Link href={`/playlist/${playlist.id}`}>{playlist.name}</Link>
                    </h2>
                    {playlist.description ? (
                      <p className="cc-card__meta" style={{ margin: '0 0 4px' }}>{playlist.description}</p>
                    ) : null}
                    <p className="cc-card__meta" style={{ margin: 0 }}>
                      {playlist.items.length} video{playlist.items.length === 1 ? '' : 's'}
                      {' · created '}{formatRelative(playlist.createdAt)}
                    </p>
                    <div className="cc-card__actions">
                      <Link
                        href={`/playlist/${playlist.id}`}
                        className="cc-pill"
                        aria-label={`Open ${playlist.name}`}
                      >
                        <PlaylistIcon size={14} /> Open
                      </Link>
                      {first ? (
                        <Link href={`/watch?v=${first.youtubeId}`} className="cc-pill">
                          Play all
                        </Link>
                      ) : null}
                    </div>
                  </div>

                  <form action={deletePlaylistAction} style={{ flex: 'none' }}>
                    <input type="hidden" name="playlistId" value={playlist.id} />
                    <button
                      type="submit"
                      className="cc-pill"
                      title={`Delete “${playlist.name}” and its ${playlist.items.length} item(s)`}
                      data-testid="delete-playlist"
                    >
                      Delete
                    </button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
