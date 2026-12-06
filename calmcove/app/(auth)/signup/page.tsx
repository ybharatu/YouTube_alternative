import { redirect } from 'next/navigation';
import { AuthForm } from '@/components/AuthForm';
import { getCurrentUser } from '@/lib/auth';
import { inviteRequired } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export default async function SignupPage() {
  const user = await getCurrentUser();
  if (user) redirect('/');
  return <AuthForm mode="signup" inviteRequired={inviteRequired()} />;
}
