'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { removeAccountAction, signOutAllAction, switchAccountAction } from '@/lib/actions';
import { CheckIcon, UserIcon } from '@/components/icons';

export interface AccountSummary {
  /** Session id — safe to put in a form. The session token is never sent to the page. */
  id: string;
  username: string;
  email: string;
  active: boolean;
}

const initial = (name: string) => name.slice(0, 1).toUpperCase();

/**
 * Account switcher.
 *
 * Mirrors how the YouTube app behaves: every account signed in on this device is
 * listed, and switching needs no password. Switching is a plain form POST to a
 * server action, so the session token never appears in the page — only the
 * session id does, and the server maps that back to the credential from an
 * httpOnly cookie.
 */
export function AccountMenu({ accounts }: { accounts: AccountSummary[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const active = accounts.find((a) => a.active) ?? accounts[0] ?? null;

  // Close on outside click and on Escape, so the panel behaves like a menu.
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="cc-account" ref={ref}>
      <button
        type="button"
        className="cc-avatar"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={active ? `Account: ${active.username}` : 'Account'}
        title={active ? `Signed in as ${active.username}` : 'Account'}
        data-testid="account-menu-toggle"
      >
        {active ? initial(active.username) : <UserIcon size={18} />}
      </button>

      {open ? (
        <div className="cc-account__panel" role="menu" data-testid="account-menu">
          <p className="cc-account__heading">Accounts on this device</p>

          {accounts.map((account) => (
            <div
              key={account.id}
              className="cc-account__row"
              data-active={account.active ? 'true' : 'false'}
            >
              <span className="cc-avatar cc-avatar--sm" aria-hidden="true">
                {initial(account.username)}
              </span>
              <span className="cc-account__who">
                <strong>{account.username}</strong>
                <span className="cc-field__hint">{account.email}</span>
              </span>
              {account.active ? (
                <span className="cc-account__active" data-testid={`active-${account.username}`}>
                  <CheckIcon size={16} /> Active
                </span>
              ) : (
                <form action={switchAccountAction}>
                  <input type="hidden" name="sessionId" value={account.id} />
                  <button
                    type="submit"
                    className="cc-btn"
                    data-testid={`switch-${account.username}`}
                  >
                    Switch
                  </button>
                </form>
              )}
            </div>
          ))}

          <div className="cc-account__actions">
            <Link
              href="/login?add=1"
              className="cc-account__action"
              onClick={() => setOpen(false)}
              data-testid="add-account"
            >
              Add another account
            </Link>

            {active ? (
              <form action={removeAccountAction}>
                <input type="hidden" name="sessionId" value={active.id} />
                <button type="submit" className="cc-account__action" data-testid="sign-out">
                  Sign out of {active.username}
                </button>
              </form>
            ) : null}

            <form action={signOutAllAction}>
              <button
                type="submit"
                className="cc-account__action cc-account__action--danger"
                data-testid="sign-out-all"
              >
                Sign out of all accounts
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
