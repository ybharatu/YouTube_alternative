'use client';

import { useEffect, useRef } from 'react';
import { recordWatchAction } from '@/lib/actions';

/**
 * Records a watch event once per watch-page mount. It lives in a client
 * component so that server-side prefetching never writes history.
 */
export function WatchRecorder({ youtubeId, source }: { youtubeId: string; source: string }) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    void recordWatchAction(youtubeId, source);
  }, [youtubeId, source]);
  return null;
}
