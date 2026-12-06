import { AppShell } from '@/components/AppShell';
import { requireUser } from '@/lib/auth';
import { getSubscriptions, getUnreadNotificationCount } from '@/lib/library';

/** Every page inside this group requires a signed-in user. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [subscriptions, unread] = await Promise.all([
    getSubscriptions(user.id),
    getUnreadNotificationCount(user.id),
  ]);

  return (
    <AppShell
      user={{ username: user.username, email: user.email }}
      unreadCount={unread}
      subscriptions={subscriptions.map((s) => ({ youtubeId: s.channel.youtubeId, title: s.channel.title }))}
    >
      {children}
    </AppShell>
  );
}
