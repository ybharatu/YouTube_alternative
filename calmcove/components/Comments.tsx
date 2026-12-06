import { isDemoMode, fetchComments, type YtComment } from '@/lib/youtube/client';
import { formatCount } from '@/lib/format';

/**
 * Comments are hidden by default. CalmCove only requests them when the user has
 * explicitly turned them on in Settings, and it never runs a toxicity check
 * unless that separate option is enabled.
 */
export async function Comments({ youtubeId, enabled }: { youtubeId: string; enabled: boolean }) {
  if (!enabled) {
    return (
      <div className="cc-panel" style={{ marginTop: 16 }} data-testid="comments-hidden">
        <h3 style={{ margin: '0 0 6px', fontSize: 14 }}>Comments are hidden</h3>
        <p className="cc-field__hint" style={{ margin: 0 }}>
          CalmCove hides comments by default because they often add stress without adding information.
          You can turn them on for your account in Settings.
        </p>
      </div>
    );
  }

  if (isDemoMode()) {
    return (
      <div className="cc-panel" style={{ marginTop: 16 }} data-testid="comments-unavailable">
        <h3 style={{ margin: '0 0 6px', fontSize: 14 }}>Comments need an API key</h3>
        <p className="cc-field__hint" style={{ margin: 0 }}>
          Comments are fetched from the YouTube Data API, which needs <code>YOUTUBE_API_KEY</code>.
          CalmCove is running in demo mode.
        </p>
      </div>
    );
  }

  let comments: YtComment[] = [];
  let error: string | null = null;
  try {
    comments = await fetchComments(youtubeId, 15);
  } catch (err) {
    error = (err as Error).message;
  }

  return (
    <div style={{ marginTop: 20 }} data-testid="comments">
      <h3 style={{ fontSize: 16, margin: '0 0 12px' }}>{comments.length} comments</h3>
      {error ? <p className="cc-notice cc-notice--error">{error}</p> : null}
      {comments.length === 0 && !error ? (
        <p className="cc-field__hint">No comments on this video.</p>
      ) : null}
      <div style={{ display: 'grid', gap: 14 }}>
        {comments.map((c) => (
          <div key={c.id} style={{ display: 'flex', gap: 10 }}>
            <span className="cc-card__avatar" aria-hidden="true">{c.author.slice(0, 1).toUpperCase()}</span>
            <div style={{ minWidth: 0 }}>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>
                {c.author} <span className="cc-field__hint">{formatCount(c.likeCount)} likes</span>
              </p>
              <p style={{ margin: '2px 0 0', fontSize: 14, whiteSpace: 'pre-wrap' }}>{c.text}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
