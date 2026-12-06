import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { formatClock, formatRelative } from '@/lib/format';
import { getHistory } from '@/lib/library';
import { clearHistoryAction, removeHistoryItemAction } from '@/lib/actions';
import { CloseIcon } from '@/components/icons';

export const dynamic = 'force-dynamic';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Local-midnight key, so "Today" means the user's today, not UTC's. */
function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function dayLabel(date: Date, now: Date): string {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfThen = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((startOfToday - startOfThen) / DAY_MS);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export default async function HistoryPage() {
  const user = await requireUser('/feed/history');
  const events = await getHistory(user.id, 60);
  const now = new Date();

  // Group by calendar day, preserving the newest-first order the query returned.
  const days: Array<{ key: string; label: string; events: typeof events }> = [];
  for (const event of events) {
    const key = dayKey(event.watchedAt);
    const last = days[days.length - 1];
    if (last && last.key === key) last.events.push(event);
    else days.push({ key, label: dayLabel(event.watchedAt, now), events: [event] });
  }

  return (
    <div className="cc-page cc-page--narrow">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 4 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Watch history</h1>
        <span className="cc-field__hint" style={{ marginLeft: 'auto' }}>
          Stored on this machine only.
        </span>
      </div>
      <p className="cc-field__hint" style={{ margin: '0 0 20px' }}>
        CalmCove records a watch when a video page opens. This history feeds the &ldquo;already seen&rdquo;
        penalty in the ranker — it is never uploaded anywhere.
      </p>

      {events.length === 0 ? (
        <div className="cc-empty" data-testid="history-empty">
          <h2 style={{ fontSize: 18, margin: '0 0 8px' }}>No watch history</h2>
          <p style={{ margin: 0 }}>
            Videos you open will show up here.{' '}
            <Link href="/" style={{ color: 'var(--cc-accent)' }}>Back to your feed</Link>.
          </p>
        </div>
      ) : (
        <>
          <form action={clearHistoryAction} style={{ marginBottom: 16 }}>
            <button type="submit" className="cc-btn" data-testid="clear-history">
              <CloseIcon size={16} /> Clear all watch history
            </button>
            <span className="cc-field__hint" style={{ display: 'block', marginTop: 6 }}>
              Removes all {events.length} recorded {events.length === 1 ? 'view' : 'views'}. This cannot be undone.
            </span>
          </form>

          {days.map((day) => (
            <section key={day.key} style={{ marginBottom: 28 }}>
              <h2 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 10px' }}>{day.label}</h2>
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 12 }}>
                {day.events.map((event) => {
                  const video = event.video;
                  const channelTitle = video.channel?.title ?? 'Unknown channel';
                  const duration = formatClock(video.durationSeconds ?? 0);
                  return (
                    <li
                      key={event.id}
                      data-testid="history-item"
                      style={{ display: 'grid', gridTemplateColumns: '168px minmax(0, 1fr) auto', gap: 12, alignItems: 'start' }}
                    >
                      <Link
                        href={`/watch?v=${video.youtubeId}&source=history`}
                        className="cc-thumb"
                        style={{ aspectRatio: '16 / 9' }}
                        aria-label={video.title}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={video.thumbnailUrl ?? ''} alt="" loading="lazy" />
                        {video.durationSeconds ? <span className="cc-thumb__duration">{duration}</span> : null}
                      </Link>

                      <div style={{ minWidth: 0 }}>
                        <Link
                          href={`/watch?v=${video.youtubeId}&source=history`}
                          style={{ fontWeight: 500, fontSize: 15, display: 'block' }}
                        >
                          {video.title}
                        </Link>
                        <span className="cc-field__hint" style={{ display: 'block' }}>
                          <Link href={`/channel/${video.channel?.youtubeId ?? ''}`}>{channelTitle}</Link>
                        </span>
                        <span className="cc-field__hint" style={{ display: 'block' }}>
                          Watched {formatRelative(event.watchedAt, now)}
                          {event.source ? ` · from ${event.source}` : ''}
                          {video.isFixture ? ' · demo fixture' : ''}
                        </span>
                      </div>

                      <form action={removeHistoryItemAction}>
                        <input type="hidden" name="eventId" value={event.id} />
                        <button
                          type="submit"
                          className="cc-icon-btn"
                          aria-label={`Remove ${video.title} from watch history`}
                          title="Remove this entry from watch history"
                          data-testid="remove-history-item"
                        >
                          <CloseIcon size={18} />
                        </button>
                      </form>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
