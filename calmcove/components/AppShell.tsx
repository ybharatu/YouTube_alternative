'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { signOutAction } from '@/lib/actions';
import {
  BellIcon, HistoryIcon, HomeIcon, LikeIcon, MenuIcon, PlaylistIcon, SaveIcon, SearchIcon,
  SettingsIcon, ShortsIcon, SubscriptionsIcon, UserIcon, WaveIcon,
} from './icons';

export interface ShellUser {
  username: string;
  email: string;
}

export interface ShellChannel {
  youtubeId: string;
  title: string;
}

/*
 * The guide's collapsed preference is a localStorage-backed external store, read
 * through useSyncExternalStore. That keeps the server render (always expanded)
 * and the client render consistent without a setState-in-effect cascade.
 */
const GUIDE_KEY = 'calmcove:guide-collapsed';
const guideListeners = new Set<() => void>();
let guideCache: boolean | null = null;

function subscribeGuide(callback: () => void) {
  guideListeners.add(callback);
  return () => { guideListeners.delete(callback); };
}
function getGuideSnapshot(): boolean {
  if (guideCache === null) {
    try { guideCache = window.localStorage.getItem(GUIDE_KEY) === '1'; } catch { guideCache = false; }
  }
  return guideCache;
}
function getGuideServerSnapshot(): boolean {
  return false;
}
function persistGuideCollapsed(next: boolean) {
  guideCache = next;
  try { window.localStorage.setItem(GUIDE_KEY, next ? '1' : '0'); } catch { /* storage unavailable */ }
  guideListeners.forEach((listener) => listener());
}

/*
 * Below 793px the guide is off-canvas and the masthead menu button opens it as a
 * drawer; at wider widths the same button collapses the guide to its mini form.
 * Those are different actions, so the button needs to know which it is.
 *
 * `useSyncExternalStore` with a server snapshot of `false` keeps hydration
 * consistent: the server renders the desktop meaning and the client corrects it.
 */
const MOBILE_QUERY = '(max-width: 792px)';

function subscribeMobile(callback: () => void) {
  const mql = window.matchMedia(MOBILE_QUERY);
  mql.addEventListener('change', callback);
  return () => mql.removeEventListener('change', callback);
}
function getMobileSnapshot(): boolean {
  return window.matchMedia(MOBILE_QUERY).matches;
}
function getMobileServerSnapshot(): boolean {
  return false;
}

const PRIMARY = [
  { href: '/', label: 'Home', icon: HomeIcon },
  { href: '/shorts', label: 'Shorts', icon: ShortsIcon },
  { href: '/feed/subscriptions', label: 'Subscriptions', icon: SubscriptionsIcon },
];

const YOU = [
  { href: '/feed/history', label: 'History', icon: HistoryIcon },
  { href: '/playlists', label: 'Playlists', icon: PlaylistIcon },
  { href: '/feed/watch-later', label: 'Watch later', icon: SaveIcon },
  { href: '/feed/liked', label: 'Liked videos', icon: LikeIcon },
];

/**
 * Application shell: fixed masthead, collapsible guide, mobile drawer and a
 * mobile bottom navigation bar. Structure and metrics follow the reference;
 * the wordmark, icons and palette are CalmCove's own.
 */
export function AppShell({
  user,
  unreadCount,
  subscriptions,
  children,
}: {
  user: ShellUser;
  unreadCount: number;
  subscriptions: ShellChannel[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(subscribeGuide, getGuideSnapshot, getGuideServerSnapshot);
  const [mobileOpen, setMobileOpen] = useState(false);
  const isMobile = useSyncExternalStore(subscribeMobile, getMobileSnapshot, getMobileServerSnapshot);

  /*
   * On a phone this opens the drawer. It used to flip the desktop collapse
   * preference, which is invisible below 793px — so the menu button did nothing
   * at all on mobile.
   */
  const toggleGuide = () => {
    if (isMobile) {
      setMobileOpen((open) => !open);
      return;
    }
    persistGuideCollapsed(!collapsed);
  };

  // Escape closes the drawer, and only the drawer: the desktop collapse is a
  // stored preference, not something a key press should silently change.
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));

  return (
    <div className="cc-shell" data-collapsed={collapsed ? 'true' : 'false'} data-mobile-open={mobileOpen ? 'true' : 'false'}>
      <header className="cc-masthead">
        <div className="cc-masthead__start">
          <button
            type="button"
            className="cc-icon-btn"
            aria-label={
              isMobile
                ? mobileOpen ? 'Close navigation' : 'Open navigation'
                : collapsed ? 'Expand navigation' : 'Collapse navigation'
            }
            aria-expanded={isMobile ? mobileOpen : !collapsed}
            onClick={toggleGuide}
            data-testid="guide-toggle"
          >
            <MenuIcon />
          </button>
          <Link href="/" className="cc-logo" aria-label="CalmCove home">
            <span style={{ color: 'var(--cc-accent)', display: 'inline-flex' }}><WaveIcon size={26} /></span>
            <span className="cc-logo__word">CalmCove</span>
            <span className="cc-logo__tag">calm first</span>
          </Link>
        </div>

        <div className="cc-masthead__center">
          <form className="cc-search" action="/results" method="get" role="search">
            <input
              className="cc-search__input"
              type="search"
              name="q"
              placeholder="Search calmly"
              aria-label="Search CalmCove"
              defaultValue=""
            />
            <button className="cc-search__btn" type="submit" aria-label="Search">
              <SearchIcon />
            </button>
          </form>
        </div>

        <div className="cc-masthead__end">
          {/* Below ~700px the reference hides the search field and offers an icon. */}
          <Link href="/results" className="cc-icon-btn cc-search--mobile-icon" aria-label="Search">
            <SearchIcon />
          </Link>
          <Link href="/notifications" className="cc-icon-btn" aria-label={`Notifications (${unreadCount} unread)`} style={{ position: 'relative' }}>
            <BellIcon />
            {unreadCount > 0 ? (
              <span
                data-testid="unread-badge"
                style={{
                  position: 'absolute', top: 2, right: 2, minWidth: 16, height: 16, borderRadius: 8,
                  background: 'var(--cc-accent)', color: '#fff', fontSize: 10, lineHeight: '16px',
                  textAlign: 'center', padding: '0 4px', fontWeight: 700,
                }}
              >
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            ) : null}
          </Link>
          <Link href="/settings" className="cc-icon-btn" aria-label="Settings"><SettingsIcon /></Link>
          <form action={signOutAction}>
            <button
              type="submit"
              className="cc-avatar"
              title={`Signed in as ${user.username} — click to sign out`}
              data-testid="sign-out"
            >
              {user.username.slice(0, 1).toUpperCase()}
            </button>
          </form>
        </div>
      </header>

      {/* Tapping the page behind the drawer closes it. */}
      {isMobile && mobileOpen ? (
        <div
          className="cc-guide-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
          data-testid="guide-backdrop"
        />
      ) : null}

      {/* One click handler closes the mobile drawer for any link inside it. */}
      <nav
        className="cc-guide"
        data-collapsed={collapsed ? 'true' : 'false'}
        aria-label="Main navigation"
        onClick={() => setMobileOpen(false)}
      >
        {PRIMARY.map(({ href, label, icon: Icon }) => (
          // The Shorts view advances its rotation per render, so it must not be
          // prefetched on hover or the position would move without a visit.
          <Link
            key={href}
            href={href}
            prefetch={href === '/shorts' ? false : undefined}
            className="cc-guide__entry"
            aria-current={isActive(href) ? 'page' : undefined}
          >
            <Icon /> <span className="cc-guide__label">{label}</span>
          </Link>
        ))}

        <div className="cc-guide__section">
          <p className="cc-guide__title">You</p>
          {YOU.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="cc-guide__entry" aria-current={isActive(href) ? 'page' : undefined}>
              <Icon /> <span className="cc-guide__label">{label}</span>
            </Link>
          ))}
          <Link href="/settings" className="cc-guide__entry" aria-current={isActive('/settings') ? 'page' : undefined}>
            <SettingsIcon /> <span className="cc-guide__label">Settings</span>
          </Link>
        </div>

        <div className="cc-guide__section">
          <p className="cc-guide__title">Subscriptions</p>
          {subscriptions.length === 0 ? (
            <p className="cc-field__hint" style={{ padding: '0 12px' }}>
              You have not subscribed to any channels yet.
            </p>
          ) : (
            subscriptions.slice(0, 12).map((s) => (
              <Link key={s.youtubeId} href={`/channel/${s.youtubeId}`} className="cc-guide__entry">
                <UserIcon /> <span className="cc-guide__label">{s.title}</span>
              </Link>
            ))
          )}
        </div>

        <div className="cc-guide__section">
          <p className="cc-guide__title">About CalmCove</p>
          <p className="cc-field__hint" style={{ padding: '0 12px' }}>
            A calm-first video feed. Heuristic filter, not medical advice. No tracking beyond this app.
          </p>
        </div>
      </nav>

      <main className="cc-shell__main">{children}</main>

      <nav className="cc-bottom-nav" aria-label="Mobile navigation">
        {[
          { href: '/', label: 'Home', icon: HomeIcon },
          { href: '/shorts', label: 'Shorts', icon: ShortsIcon },
          { href: '/feed/subscriptions', label: 'Subs', icon: SubscriptionsIcon },
          { href: '/feed/history', label: 'You', icon: UserIcon },
        ].map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="cc-bottom-nav__item" aria-current={isActive(href) ? 'page' : undefined}>
            <Icon /> <span>{label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
