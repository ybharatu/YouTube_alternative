import Link from 'next/link';
import { toggleWatchLaterAction } from '@/lib/actions';
import type { CardData } from '@/lib/card';
import { formatCount, formatDuration, formatRelative } from '@/lib/format';
import { ChannelAvatar } from './ChannelAvatar';
import { FeedbackBar } from './FeedbackBar';
import { WhyPanel } from './WhyPanel';
import { LikeIcon, SaveIcon, WaveIcon } from './icons';

export interface CardViewSettings {
  hideViewCounts: boolean;
  hideLikeCounts: boolean;
}

/**
 * One video card: thumbnail, channel row, title, metadata, then CalmCove's
 * feedback and explanation controls. Layout metrics follow the reference
 * (16:9 thumbnail, 12px radius, 2-line title, 36px avatar).
 */
export function VideoCard({
  card,
  settings,
  feedback,
  saved,
  liked = false,
}: {
  card: CardData;
  settings: CardViewSettings;
  feedback: string[];
  saved: boolean;
  liked?: boolean;
}) {
  const duration = formatDuration(card.durationSeconds);
  const count = settings.hideViewCounts ? null : formatCount(card.viewCount);
  const isCalm = card.calm >= 0.85;

  return (
    <article className="cc-card" data-testid="video-card" data-youtube-id={card.youtubeId}>
      <Link href={`/watch?v=${card.youtubeId}`} className="cc-thumb" aria-label={card.title}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={card.thumbnailUrl ?? ''} alt="" loading="lazy" width={640} height={360} />
        {duration ? <span className="cc-thumb__duration">{duration}</span> : null}
        {isCalm ? (
          <span
            title="CalmCove scored this as especially calm"
            style={{
              position: 'absolute', left: 8, top: 8, display: 'inline-flex', alignItems: 'center', gap: 4,
              background: 'rgba(255,255,255,0.92)', color: '#0f5d54', borderRadius: 999,
              padding: '2px 8px', fontSize: 11, fontWeight: 600,
            }}
          >
            <WaveIcon size={12} /> calm
          </span>
        ) : null}
      </Link>

      <div className="cc-card__row">
        <Link href={`/channel/${card.channelYoutubeId}`} className="cc-card__avatar" tabIndex={-1}>
          <ChannelAvatar src={card.channelThumbnailUrl} name={card.channelTitle} />
        </Link>
        <div style={{ minWidth: 0 }}>
          <h3 className="cc-card__title">
            <Link href={`/watch?v=${card.youtubeId}`}>{card.title}</Link>
          </h3>
          {/* The reference puts channel, view count and age on a single line. */}
          <p className="cc-card__meta" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            <Link href={`/channel/${card.channelYoutubeId}`}>{card.channelTitle}</Link>
            {count ? ` · ${count}` : ''} · {formatRelative(card.publishedAt)}
            {card.isExploration ? ' · new to you' : ''}
          </p>

          {/* One row: feedback, why, save — all icon-only. */}
          <div className="cc-card__actions">
            <FeedbackBar youtubeId={card.youtubeId} active={feedback} topic={card.topic} compact />
            <WhyPanel
              title={card.title}
              score={card.score}
              relevance={card.relevance}
              calm={card.calm}
              freshness={card.freshness}
              quality={card.quality}
              factors={card.factors}
              isExploration={card.isExploration}
            />
            <form action={toggleWatchLaterAction} style={{ display: 'inline' }}>
              <input type="hidden" name="youtubeId" value={card.youtubeId} />
              <button
                type="submit"
                className="cc-iconpill"
                aria-pressed={saved}
                aria-label={saved ? 'Saved to Watch later' : 'Save to Watch later'}
                title={saved ? 'Saved to Watch later' : 'Save to Watch later'}
                data-testid="card-save"
              >
                <SaveIcon size={15} />
              </button>
            </form>
            {liked ? (
              <span
                className="cc-iconpill"
                aria-pressed="true"
                aria-label="Liked"
                title="You liked this"
                data-testid="card-liked"
              >
                <LikeIcon size={15} />
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  );
}
