'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { formatClock } from '@/lib/format';

/* Minimal typings for the official IFrame Player API. */
interface YTPlayer {
  playVideo(): void;
  pauseVideo(): void;
  getCurrentTime(): number;
  getDuration(): number;
  destroy(): void;
}
interface YTNamespace {
  Player: new (el: HTMLElement | string, opts: Record<string, unknown>) => YTPlayer;
  PlayerState: { PLAYING: number; PAUSED: number; ENDED: number };
}
declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<YTNamespace> | null = null;

/** Loads the official IFrame API exactly once per document. */
function loadYouTubeApi(): Promise<YTNamespace> {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'));
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      if (window.YT?.Player) resolve(window.YT);
      else reject(new Error('IFrame API loaded without YT.Player'));
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => reject(new Error('Could not load the YouTube IFrame API'));
    document.head.appendChild(script);
  });
  return apiPromise;
}

const STORAGE_KEY = 'calmcove:watchtime';

function readTodaySeconds(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { day: string; seconds: number };
    const today = new Date().toISOString().slice(0, 10);
    return parsed.day === today ? parsed.seconds : 0;
  } catch {
    return 0;
  }
}

function writeTodaySeconds(seconds: number) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      day: new Date().toISOString().slice(0, 10), seconds,
    }));
  } catch {
    /* storage unavailable — the reminder is best-effort */
  }
}

/*
 * Watch time for today is a localStorage-backed external store. Reading it
 * through useSyncExternalStore avoids a setState-in-effect cascade and keeps the
 * server render (0) and the client render consistent.
 */
const watchListeners = new Set<() => void>();
let watchCache: number | null = null;

function subscribeWatchTime(callback: () => void) {
  watchListeners.add(callback);
  return () => { watchListeners.delete(callback); };
}
function getWatchSecondsSnapshot(): number {
  if (watchCache === null) watchCache = readTodaySeconds();
  return watchCache;
}
function getWatchServerSnapshot(): number {
  return 0;
}
function bumpWatchSeconds(): number {
  watchCache = (watchCache ?? 0) + 1;
  writeTodaySeconds(watchCache);
  watchListeners.forEach((listener) => listener());
  return watchCache;
}

/**
 * The video player. CalmCove only ever plays videos through YouTube's official
 * IFrame embed: no streams are downloaded, proxied or re-hosted. Autoplay is
 * off unless the user explicitly turns it on.
 */
export function Player({
  youtubeId,
  title,
  autoplay,
  reminderMinutes,
}: {
  youtubeId: string;
  title: string;
  autoplay: boolean;
  reminderMinutes: number | null;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(0);
  const watchSeconds = useSyncExternalStore(
    subscribeWatchTime, getWatchSecondsSnapshot, getWatchServerSnapshot,
  );
  const [reminderHit, setReminderHit] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let player: YTPlayer | null = null;

    loadYouTubeApi()
      .then((YT) => {
        if (cancelled || !hostRef.current) return;
        player = new YT.Player(hostRef.current, {
          videoId: youtubeId,
          playerVars: {
            autoplay: autoplay ? 1 : 0,
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: () => { if (!cancelled) setStatus('ready'); },
            onStateChange: (e: { data: number }) => {
              const isPlaying = e.data === YT.PlayerState.PLAYING;
              setPlaying(isPlaying);
              if (e.data === YT.PlayerState.PLAYING || e.data === YT.PlayerState.PAUSED || e.data === YT.PlayerState.ENDED) {
                try { setDuration(player?.getDuration() ?? 0); } catch { /* ignore */ }
              }
            },
            onError: () => {
              if (!cancelled) {
                setStatus('error');
                setError('This video could not be played. It may be private, region-locked or removed.');
              }
            },
          },
        });
        playerRef.current = player;
      })
      .catch((err: Error) => {
        if (!cancelled) { setStatus('error'); setError(err.message); }
      });

    return () => {
      cancelled = true;
      try { player?.destroy(); } catch { /* ignore */ }
      playerRef.current = null;
    };
  }, [youtubeId, autoplay]);

  // Ticks while playing: drives the progress readout and the watch-time reminder.
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      const p = playerRef.current;
      if (p) {
        try { setElapsed(p.getCurrentTime()); } catch { /* ignore */ }
      }
      const total = bumpWatchSeconds();
      if (reminderMinutes && total >= reminderMinutes * 60) setReminderHit(true);
    }, 1000);
    return () => window.clearInterval(id);
  }, [playing, reminderMinutes]);

  const takeBreak = useCallback(() => {
    try { playerRef.current?.pauseVideo(); } catch { /* ignore */ }
    setReminderHit(false);
  }, []);

  return (
    <div>
      <div className="cc-player" data-testid="player">
        <div ref={hostRef} id={`yt-player-${youtubeId}`} />
        {status === 'loading' ? (
          <p style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#bbb', margin: 0 }}>
            Loading the YouTube player…
          </p>
        ) : null}
      </div>

      <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' }}>
        <span className="cc-field__hint" data-testid="player-status">
          {status === 'error' ? (error ?? 'Player unavailable') : playing ? 'Playing' : 'Paused'}
        </span>
        {duration > 0 ? (
          <span className="cc-field__hint">
            {formatClock(elapsed)} / {formatClock(duration)}
          </span>
        ) : null}
        <span className="cc-field__hint" title="Stored only in this browser">
          Watched today: {formatClock(watchSeconds)}
        </span>
        <span className="cc-field__hint">
          Played through YouTube&apos;s official embedded player.
        </span>
      </div>

      {reminderHit ? (
        <div className="cc-notice cc-notice--info" role="status" style={{ marginTop: 12 }}>
          <span aria-hidden="true">◍</span>
          <span>
            You have been watching for {reminderMinutes} minutes today.
            <button type="button" className="cc-pill" style={{ marginLeft: 10 }} onClick={takeBreak}>
              Take a break
            </button>
          </span>
        </div>
      ) : null}
      <h1 className="cc-watch__title" data-testid="watch-title">{title}</h1>
    </div>
  );
}
