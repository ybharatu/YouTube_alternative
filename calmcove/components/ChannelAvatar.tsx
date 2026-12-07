'use client';

import { useState } from 'react';
import { initials } from '@/lib/format';

/**
 * A channel avatar, falling back to initials.
 *
 * This has to be a client component for one reason: if the image fails to load it
 * should fall back to initials, and that needs an `onError` handler. The URLs come
 * from YouTube's CDN and can rot, and a broken-image glyph inside a 36px circle
 * reads as a bug rather than as a missing picture.
 *
 * The image bytes come straight from the CDN, so this costs no Data API quota —
 * only the URL itself comes from an API response, and that is one we already fetch.
 */
export function ChannelAvatar({
  src,
  name,
  size = 32,
  className = '',
}: {
  src: string | null | undefined;
  name: string;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(src) && !failed;

  return (
    <span
      className={`cc-avatar cc-avatar--channel ${className}`.trim()}
      style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.42)) }}
      aria-hidden="true"
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src as string}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        initials(name)
      )}
    </span>
  );
}
