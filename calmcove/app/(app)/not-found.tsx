import Link from 'next/link';

/**
 * In-app 404. It renders inside the application shell, so a missing channel or
 * an id that does not belong to the signed-in user keeps the normal navigation
 * instead of dropping to a chrome-less framework error page.
 */
export default function AppNotFound() {
  return (
    <div className="cc-page cc-page--narrow">
      <div className="cc-empty" data-testid="not-found">
        <h1 style={{ fontSize: 20, margin: '0 0 8px' }}>Not found</h1>
        <p style={{ margin: 0 }}>
          CalmCove does not have a page at that address — or the thing you asked for is not yours to
          see. Either way, there is nothing here to autoplay.
        </p>
        <p style={{ marginTop: 12 }}>
          <Link href="/" style={{ color: 'var(--cc-accent)' }}>Back to your feed</Link>
          {' · '}
          <Link href="/playlists" style={{ color: 'var(--cc-accent)' }}>Your playlists</Link>
        </p>
      </div>
    </div>
  );
}
