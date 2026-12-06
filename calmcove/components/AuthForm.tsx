'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { signInAction, signUpAction, type ActionState } from '@/lib/actions';
import { WaveIcon } from './icons';

const INITIAL: ActionState = { ok: false };

/**
 * Local email/password form. CalmCove has no third-party sign-in: accounts and
 * sessions live entirely in the local SQLite database.
 */
export function AuthForm({
  mode,
  next,
  inviteRequired = false,
  adding = false,
}: {
  mode: 'login' | 'signup';
  next?: string;
  /** When true, sign-up is gated and the invite field is shown. */
  inviteRequired?: boolean;
  /** True when adding another account to the device rather than signing in fresh. */
  adding?: boolean;
}) {
  const action = mode === 'login' ? signInAction : signUpAction;
  const [state, formAction, pending] = useActionState(action, INITIAL);

  return (
    <div style={{ maxWidth: 420, margin: '8vh auto', padding: 24 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
        <span style={{ color: 'var(--cc-accent)', display: 'inline-flex' }}><WaveIcon size={28} /></span>
        <span style={{ fontSize: 24, fontWeight: 700 }}>CalmCove</span>
      </div>
      <h1 style={{ fontSize: 20, fontWeight: 700, margin: '0 0 6px' }}>
        {adding ? 'Add another account' : mode === 'login' ? 'Sign in' : 'Create your account'}
      </h1>
      <p className="cc-field__hint" style={{ marginBottom: 20 }}>
        {adding
          ? 'Sign in below and this account is added to the switcher. Your other accounts stay signed in.'
          : 'A calm-first video feed. Sign in to keep your own subscriptions, history and calm settings.'}
      </p>

      <form action={formAction}>
        {next ? <input type="hidden" name="next" value={next} /> : null}
        {/*
          Sign-in accepts either identifier. `type="email"` would refuse a
          username, so the login field is plain text and is only validated as an
          email on the sign-up path.
        */}
        <div className="cc-field">
          <label htmlFor={mode === 'login' ? 'identifier' : 'email'}>
            {mode === 'login' ? 'Email or username' : 'Email'}
          </label>
          {mode === 'login' ? (
            <input
              id="identifier"
              name="identifier"
              type="text"
              autoComplete="username"
              required
              data-testid="identifier"
            />
          ) : (
            <input id="email" name="email" type="email" autoComplete="email" required />
          )}
        </div>
        {mode === 'signup' ? (
          <div className="cc-field">
            <label htmlFor="username">Username</label>
            <input id="username" name="username" type="text" autoComplete="username" required minLength={2} />
          </div>
        ) : null}
        {mode === 'signup' && inviteRequired ? (
          <div className="cc-field">
            <label htmlFor="inviteCode">Invite code</label>
            <input
              id="inviteCode"
              name="inviteCode"
              type="text"
              autoComplete="off"
              required
              data-testid="invite-code"
            />
            <span className="cc-field__hint">
              CalmCove is invite-only. Ask whoever sent you the link for the code.
            </span>
          </div>
        ) : null}
        <div className="cc-field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            required
            minLength={mode === 'signup' ? 8 : undefined}
          />
          {mode === 'signup' ? <span className="cc-field__hint">At least 8 characters.</span> : null}
        </div>

        {state.error ? (
          <p className="cc-notice cc-notice--error" data-testid="auth-error" role="alert">{state.error}</p>
        ) : null}

        <button className="cc-btn cc-btn--primary" type="submit" disabled={pending} style={{ width: '100%', justifyContent: 'center' }}>
          {pending ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
        </button>
      </form>

      <p style={{ marginTop: 16, fontSize: 13, color: 'var(--cc-text-secondary)' }}>
        {mode === 'login' ? (
          <>No account yet? <Link href="/signup" style={{ color: 'var(--cc-accent)' }}>Create one</Link>.</>
        ) : (
          <>Already have an account? <Link href="/login" style={{ color: 'var(--cc-accent)' }}>Sign in</Link>.</>
        )}
      </p>
    </div>
  );
}
