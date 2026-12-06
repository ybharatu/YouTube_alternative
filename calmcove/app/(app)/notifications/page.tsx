import Link from 'next/link';
import { NoticeBanner } from '@/components/NoticeBanner';
import { requireUser } from '@/lib/auth';
import { formatRelative } from '@/lib/format';
import { getNotifications } from '@/lib/library';
import {
  markNotificationsReadAction,
  markOneNotificationReadAction,
  syncNotificationsAction,
} from '@/lib/actions';
import { BellIcon, CheckIcon } from '@/components/icons';

export const dynamic = 'force-dynamic';

/**
 * Notifications are generated locally: `syncNotificationsAction` looks at the
 * channels you follow and records new uploads in this database. Nothing is
 * pushed from a server, and CalmCove sends no email or device notification.
 */
export default async function NotificationsPage() {
  const user = await requireUser('/notifications');
  const notifications = await getNotifications(user.id, 50);
  const unread = notifications.filter((n) => n.readAt === null).length;

  return (
    <div className="cc-page cc-page--narrow">
      <h1 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 4px' }}>Notifications</h1>
      <p className="cc-field__hint" style={{ margin: '0 0 20px' }}>
        {notifications.length === 0
          ? 'Nothing here yet.'
          : `${notifications.length} notification${notifications.length === 1 ? '' : 's'}, ${unread} unread.`}
        {' '}CalmCove generates these itself from the channels you follow — there is no push service,
        no digest email and no per-video chatter.
      </p>

      <div className="cc-panel" style={{ marginBottom: 20, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <form action={syncNotificationsAction}>
          <button type="submit" className="cc-btn" data-testid="sync-notifications">
            <BellIcon size={18} /> Check for new uploads
          </button>
        </form>
        <form action={markNotificationsReadAction}>
          <button
            type="submit"
            className="cc-btn"
            disabled={unread === 0}
            title={unread === 0 ? 'Everything is already read.' : `Mark ${unread} notification(s) as read`}
            data-testid="mark-all-read"
          >
            <CheckIcon size={18} /> Mark all read
          </button>
        </form>
        <span className="cc-field__hint" style={{ flex: '1 1 200px' }}>
          &ldquo;Check for new uploads&rdquo; reads your subscribed channels&apos; cached videos and creates a
          local entry for any upload newer than the subscription. It is a local database job, not a
          network notification.
        </span>
      </div>

      {notifications.length === 0 ? (
        <div className="cc-empty" data-testid="notifications-empty">
          <BellIcon size={32} />
          <h2 style={{ fontSize: 18, margin: '8px 0' }}>No notifications</h2>
          <p style={{ margin: 0 }}>
            Subscribe to a channel, then press <strong>Check for new uploads</strong>.
          </p>
        </div>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }} data-testid="notification-list">
          {notifications.map((n) => {
            const isUnread = n.readAt === null;
            return (
              <li
                key={n.id}
                data-testid="notification-row"
                data-unread={isUnread ? '1' : '0'}
                style={{
                  display: 'flex',
                  gap: 12,
                  alignItems: 'flex-start',
                  padding: '12px 14px',
                  borderRadius: 12,
                  border: '1px solid var(--cc-border)',
                  background: isUnread ? 'var(--cc-accent-soft)' : 'var(--cc-surface)',
                }}
              >
                <span style={{ color: isUnread ? 'var(--cc-accent-strong)' : 'var(--cc-text-secondary)', flex: 'none' }}>
                  <BellIcon size={18} />
                </span>
                <div style={{ minWidth: 0, flex: '1 1 auto' }}>
                  <p style={{ margin: 0, fontWeight: isUnread ? 700 : 500 }}>{n.title}</p>
                  {n.body ? <p className="cc-card__meta" style={{ margin: '2px 0 0' }}>{n.body}</p> : null}
                  <p className="cc-field__hint" style={{ margin: '4px 0 0' }}>
                    {formatRelative(n.createdAt)} · {n.kind}
                    {isUnread ? ' · unread' : ''}
                  </p>
                  {n.video ? (
                    <Link
                      href={`/watch?v=${n.video.youtubeId}&source=notification`}
                      style={{ color: 'var(--cc-accent)', fontSize: 13, display: 'inline-block', marginTop: 4 }}
                    >
                      Open video
                    </Link>
                  ) : null}
                </div>
                {isUnread ? (
                  <form action={markOneNotificationReadAction} style={{ flex: 'none' }}>
                    <input type="hidden" name="id" value={n.id} />
                    <button
                      type="submit"
                      className="cc-pill"
                      title="Mark this notification as read"
                      aria-label={`Mark “${n.title}” as read`}
                      data-testid="mark-one-read"
                    >
                      <CheckIcon size={14} /> Mark read
                    </button>
                  </form>
                ) : (
                  <span className="cc-field__hint" style={{ flex: 'none' }}>Read</span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <NoticeBanner notices={[{
        kind: 'info',
        message: 'Notifications are stored in this app\u2019s local database only. CalmCove has no server push, and deleting your browser data removes them.',
      }]} />
    </div>
  );
}
