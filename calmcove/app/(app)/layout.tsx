import { AppShell } from '@/components/AppShell';
import { listDeviceAccounts, requireUser } from '@/lib/auth';
import { getSubscriptions, getUnreadNotificationCount } from '@/lib/library';

/** Every page inside this group requires a signed-in user. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [subscriptions, unread] = await Promise.all([
    getSubscriptions(user.id),
    getUnreadNotificationCount(user.id),
  ]);

  // Every account signed in on this device, for the switcher.
  const accounts = await listDeviceAccounts();

  return (
    <AppShell
      accounts={accounts.map((a) => ({
        id: a.id, username: a.username, email: a.email, active: a.active,
      }))}
      unreadCount={unread}
      subscriptions={subscriptions.map((s) => ({ youtubeId: s.channel.youtubeId, title: s.channel.title }))}
    >
      {children}
    </AppShell>
  );
}
