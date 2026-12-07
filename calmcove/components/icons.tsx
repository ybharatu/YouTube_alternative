import type { SVGProps } from 'react';

/**
 * CalmCove's own icon set: 24x24 outline glyphs drawn for this app. They follow
 * the reference's icon *metrics* (24px box, 2px stroke, rounded joins) without
 * copying YouTube's artwork.
 */
type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Base({ size = 24, children, ...rest }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const MenuIcon = (p: IconProps) => (
  <Base {...p}><path d="M4 6h16M4 12h16M4 18h16" /></Base>
);
export const SearchIcon = (p: IconProps) => (
  <Base {...p}><circle cx="11" cy="11" r="6" /><path d="m20 20-4.2-4.2" /></Base>
);
export const HomeIcon = (p: IconProps) => (
  <Base {...p}><path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" /></Base>
);
export const ShortsIcon = (p: IconProps) => (
  <Base {...p}><rect x="7" y="3" width="10" height="18" rx="3" /><path d="m11 9 4 3-4 3z" /></Base>
);
export const SubscriptionsIcon = (p: IconProps) => (
  <Base {...p}><path d="M5 7h11a2 2 0 0 1 2 2v0" /><rect x="3" y="9" width="14" height="11" rx="2" /><path d="m9 13 4 2.5-4 2.5z" /></Base>
);
export const HistoryIcon = (p: IconProps) => (
  <Base {...p}><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1M3.5 5v4h4" /><path d="M12 8v4.5l3 1.8" /></Base>
);
export const PlaylistIcon = (p: IconProps) => (
  <Base {...p}><path d="M4 7h10M4 12h10M4 17h6" /><path d="m16 11 5 3-5 3z" /></Base>
);
export const LikeIcon = (p: IconProps) => (
  <Base {...p}><path d="M7 21V10l4-7a2 2 0 0 1 2 2v5h5a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 16.8 21z" /><path d="M7 10H4v11h3" /></Base>
);
export const HeartHandIcon = (p: IconProps) => (
  <Base {...p}><path d="M12 20s-7-4.3-7-9.3A3.7 3.7 0 0 1 12 8a3.7 3.7 0 0 1 7 2.7c0 5-7 9.3-7 9.3z" /></Base>
);
export const BellIcon = (p: IconProps) => (
  <Base {...p}><path d="M6 9a6 6 0 1 1 12 0c0 4 1.5 5.5 1.5 5.5h-15S6 13 6 9z" /><path d="M10 18a2 2 0 0 0 4 0" /></Base>
);
export const SettingsIcon = (p: IconProps) => (
  <Base {...p}><circle cx="12" cy="12" r="3" /><path d="M12 3v2.2M12 18.8V21M4.2 7.5l1.9 1.1M17.9 15.4l1.9 1.1M4.2 16.5l1.9-1.1M17.9 8.6l1.9-1.1" /></Base>
);
export const UserIcon = (p: IconProps) => (
  <Base {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></Base>
);
export const PlayIcon = (p: IconProps) => (
  <Base {...p}><path d="M7 4.5 19 12 7 19.5z" /></Base>
);
export const SaveIcon = (p: IconProps) => (
  <Base {...p}><path d="M6 4h12v16l-6-4-6 4z" /></Base>
);
export const ShareIcon = (p: IconProps) => (
  <Base {...p}><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7" /><path d="M12 16V3m0 0L8 7m4-4 4 4" /></Base>
);
export const InfoIcon = (p: IconProps) => (
  <Base {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></Base>
);
export const SparkIcon = (p: IconProps) => (
  <Base {...p}><path d="M12 3.5 13.9 9l5.6 1.9-5.6 1.9L12 18.5 10.1 12.8 4.5 10.9 10.1 9z" /></Base>
);
export const StressIcon = (p: IconProps) => (
  <Base {...p}><circle cx="12" cy="12" r="9" /><path d="M8.5 15.5c1-1.2 2.2-1.8 3.5-1.8s2.5.6 3.5 1.8" /><path d="M9 9.5h.01M15 9.5h.01" /></Base>
);
export const CloseIcon = (p: IconProps) => (
  <Base {...p}><path d="m6 6 12 12M18 6 6 18" /></Base>
);
export const CheckIcon = (p: IconProps) => (
  <Base {...p}><path d="m5 13 4.5 4.5L19 7" /></Base>
);
export const WaveIcon = (p: IconProps) => (
  <Base {...p}><path d="M3 14c2.5 0 2.5-4 5-4s2.5 4 5 4 2.5-4 5-4 2.5 4 3 4" /></Base>
);

/* Added for the full-screen Shorts player: explicit pause / next / previous. */
export const PauseIcon = (p: IconProps) => (
  <Base {...p}><path d="M9 5v14M15 5v14" /></Base>
);
export const NextIcon = (p: IconProps) => (
  <Base {...p}><path d="m9 5 7 7-7 7" /></Base>
);
export const PrevIcon = (p: IconProps) => (
  <Base {...p}><path d="m15 5-7 7 7 7" /></Base>
);

/* A tag, for "mute this topic". */
export const TagIcon = (p: IconProps) => (
  <Base {...p}><path d="M3 12V4h8l10 10-8 8z" /><path d="M7.5 7.5h.01" /></Base>
);
