/**
 * Loader for the official YouTube IFrame Player API.
 *
 * Shared by the watch-page player and the full-screen Shorts player so the API
 * script is only ever injected once per document.
 *
 * This module is client-only by nature but deliberately carries no `server-only`
 * marker, because client components import it.
 */

export interface YTPlayer {
  playVideo(): void;
  pauseVideo(): void;
  getCurrentTime(): number;
  getDuration(): number;
  destroy(): void;
}

export interface YTNamespace {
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
export function loadYouTubeApi(): Promise<YTNamespace> {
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

/**
 * Player options shared by both players.
 *
 * `autoplay` is passed through rather than hard-coded: CalmCove starts nothing on
 * its own by default, and the user's setting decides otherwise.
 */
export function basePlayerVars(autoplay: boolean): Record<string, unknown> {
  return {
    autoplay: autoplay ? 1 : 0,
    rel: 0,
    modestbranding: 1,
    playsinline: 1,
  };
}
