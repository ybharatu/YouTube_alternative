import type { FeedNotice } from '@/lib/feed';

const ICONS: Record<FeedNotice['kind'], string> = {
  demo: '◍',
  quota: '⏳',
  error: '!',
  info: 'i',
};

/** Visible banner for demo mode, quota exhaustion and API/network failures. */
export function NoticeBanner({ notices }: { notices: FeedNotice[] }) {
  if (notices.length === 0) return null;
  const seen = new Set<string>();
  const unique = notices.filter((n) => {
    const key = `${n.kind}:${n.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return (
    <div>
      {unique.map((n) => (
        <div key={`${n.kind}:${n.message}`} className={`cc-notice cc-notice--${n.kind}`} role="status">
          <span aria-hidden="true" style={{ fontWeight: 700 }}>{ICONS[n.kind]}</span>
          <span>{n.message}</span>
        </div>
      ))}
    </div>
  );
}
