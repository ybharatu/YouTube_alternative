import { redirect } from 'next/navigation';
import { AuthForm } from '@/components/AuthForm';
import { getCurrentUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; add?: string }>;
}) {
  const { next, add } = await searchParams;
  const adding = add === '1';

  // Signed-in visitors normally go straight to the feed, but `?add=1` is how the
  // account switcher adds a second account — that path has to stay reachable or
  // "Add another account" bounces off this redirect.
  if (!adding) {
    const user = await getCurrentUser();
    if (user) redirect('/');
  }

  return <AuthForm mode="login" next={next} adding={adding} />;
}
