'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toggleSubscriptionAction } from '@/lib/actions';
import { loadYouTubeApi, type YTPlayer } from '@/lib/youtube-iframe';
import { CloseIcon, PauseIcon, PlayIcon } from '@/components/icons';

/** Horizontal distance, in pixels, that counts as a swipe rather than a tap. */
const SWIPE_MIN_PX = 45;

export interface ShortNeighbour {
  youtubeId: string;
  title: string;
  /** Destination of the next/previous link, including the window it belongs to. */
  href: string;
}

/**
 * Full-screen Shorts player.
 *
 * Deliberately not a YouTube clone: there is **no autoplay** unless the viewer
 * has turned it on in settings, and next/previous are explicit buttons rather
 * than an endless swipe. The list always ends, and nothing starts on its own —
 * which is the whole point of CalmCove.
 *
 * Closing calls `router.back()` so the grid you came from is restored from
 * Next's client cache, showing the same shorts you were looking at.
 */
export function ShortPlayer({
  youtubeId,
  title,
  channelTitle,
  channelYoutubeId,
  subscribed,
  autoplay,
  prev,
  next,
  position,
  total,
}: {
  youtubeId: string;
  title: string;
  channelTitle: string;
  channelYoutubeId: string;
  subscribed: boolean;
  autoplay: boolean;
  prev: ShortNeighbour | null;
  next: ShortNeighbour | null;
  position: number;
  total: number;
}) {
  const router = useRouter();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(autoplay);
  const [failed, setFailed] = useState(false);

  /*
   * Closing has to work in **one** click, however many shorts were viewed.
   *
   * Next/Previous below use `replace`, not `push`, so the whole run of shorts
   * occupies a single history entry: grid -> short -> (replaced) -> short ...
   * Without that, every Next pushed an entry and closing unwound them one at a
   * time, which is exactly the "I have to click X many times" bug.
   */
  const close = useCallback(() => {
    if (typeof window !== 'undefined' && window.history.length > 1) router.back();
    else router.replace('/shorts');
  }, [router]);

  useEffect(() => {
    let cancelled = false;

    loadYouTubeApi()
      .then((api) => {
        if (cancelled || !hostRef.current) return;
        playerRef.current = new api.Player(hostRef.current, {
          videoId: youtubeId,
          playerVars: {
            autoplay: autoplay ? 1 : 0,
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
          },
          events: {
            onReady: (event: { target: YTPlayer }) => {
              if (cancelled) return;
              setReady(true);
              if (autoplay) event.target.playVideo();
            },
            onStateChange: (event: { data: number }) => {
              if (cancelled) return;
              setPlaying(event.data === api.PlayerState.PLAYING);
            },
          },
        });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
      try {
        playerRef.current?.destroy();
      } catch {
        /* the iframe may already be gone */
      }
      playerRef.current = null;
    };
  }, [youtubeId, autoplay]);

  // Escape closes, and the arrow keys move between shorts — the same shortcuts
  // the buttons expose, so the keyboard and the pointer agree.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      // `replace` for the same reason as the buttons: one history entry.
      if (e.key === 'ArrowRight' && next) router.replace(next.href);
      if (e.key === 'ArrowLeft' && prev) router.replace(prev.href);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close, next, prev, router]);

  // Scroll position is irrelevant behind a fixed overlay, and letting the page
  // scroll underneath makes the close feel broken.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const toggle = () => {
    const player = playerRef.current;
    if (!player) return;
    if (playing) player.pauseVideo();
    else player.playVideo();
  };

  /*
   * Swipe navigation.
   *
   * The YouTube iframe is a separate document, so touches that land inside it
   * never reach us. A transparent layer sits over the video to catch them: swipe
   * left or right to move, tap to play or pause. That does mean YouTube's own
   * in-iframe controls are unreachable here — which is the trade for gesture
   * navigation, and matches how Shorts behaves anyway (no scrub bar).
   */
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const handledByTouch = useRef(false);

  const onTouchStart = (event: React.TouchEvent) => {
    const touch = event.touches[0];
    touchStart.current = { x: touch.clientX, y: touch.clientY };
    handledByTouch.current = false;
  };

  const onTouchEnd = (event: React.TouchEvent) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start) return;

    const touch = event.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    // A touch always produces a following synthetic click; swallow it.
    handledByTouch.current = true;

    if (Math.abs(dx) >= SWIPE_MIN_PX && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) {
        if (next) router.replace(next.href);
      } else if (prev) {
        router.replace(prev.href);
      }
      return;
    }
    toggle();
  };

  const onGestureClick = () => {
    if (handledByTouch.current) {
      handledByTouch.current = false;
      return;
    }
    toggle();
  };

  return (
    <div className="cc-short-full" data-testid="short-fullscreen">
      <div className="cc-short-full__bar">
        <button
          type="button"
          className="cc-icon-btn cc-short-full__close"
          onClick={close}
          aria-label="Close and go back to the grid"
          data-testid="short-close"
        >
          <CloseIcon />
        </button>
        <span className="cc-short-full__count">
          {position + 1} / {total}
        </span>
      </div>

      <div className="cc-short-full__stage">
        <div className="cc-short-full__frame">
          {/*
            The IFrame API *replaces* the element it is given with its own
            <iframe>. Handing it a React-managed node means React later tries to
            remove a node that is already gone, so the API gets this inner child
            and the outer element stays under React's control.
          */}
          <div className="cc-short-full__host">
            <div ref={hostRef} />
          </div>
          {/* Sits above the iframe so swipes and taps reach us at all. */}
          {ready && !failed ? (
            <div
              className="cc-short-full__gestures"
              onTouchStart={onTouchStart}
              onTouchEnd={onTouchEnd}
              onClick={onGestureClick}
              data-testid="short-gestures"
            />
          ) : null}
          {!ready && !failed ? <span className="cc-field__hint">Loading player…</span> : null}
          {failed ? (
            <p className="cc-field__hint" style={{ padding: 16, textAlign: 'center' }}>
              The YouTube player could not load. Check your connection or any content blocker.
            </p>
          ) : null}
        </div>

        {/* Nothing plays by itself: this is the only way to start. */}
        {ready && !playing ? (
          <button
            type="button"
            className="cc-short-full__play"
            onClick={toggle}
            aria-label={`Play ${title}`}
            data-testid="short-play"
          >
            <PlayIcon size={34} />
          </button>
        ) : null}
        {ready && playing ? (
          <button
            type="button"
            className="cc-short-full__pause"
            onClick={toggle}
            aria-label="Pause"
            data-testid="short-pause"
          >
            <PauseIcon size={22} />
          </button>
        ) : null}
      </div>

      <div className="cc-short-full__foot">
        <p className="cc-short-full__title">{title}</p>

        {/*
          Subscribe without leaving the player, the way the YouTube app does.
          The action revalidates rather than redirecting, so this re-renders in
          place and the button flips to "Subscribed".
        */}
        <div className="cc-short-full__channel">
          <span className="cc-field__hint">{channelTitle}</span>
          {channelYoutubeId ? (
            <form action={toggleSubscriptionAction}>
              <input type="hidden" name="channelYoutubeId" value={channelYoutubeId} />
              <input type="hidden" name="channelTitle" value={channelTitle} />
              <button
                type="submit"
                className={subscribed ? 'cc-btn' : 'cc-btn cc-btn--primary'}
                aria-pressed={subscribed}
                data-testid="short-subscribe"
              >
                {subscribed ? 'Subscribed' : 'Subscribe'}
              </button>
            </form>
          ) : null}
        </div>

        {/*
          Swiping is the gesture, so there are no Previous/Next buttons. The arrow
          keys still work, and the hint names both so the interaction is
          discoverable rather than something you have to guess.
        */}
        <p className="cc-field__hint" style={{ margin: '14px 0 0' }} data-testid="short-hint">
          {next
            ? 'Swipe left for the next short, or use the arrow keys.'
            : 'This is the last short in this set.'}
        </p>
      </div>
    </div>
  );
}
