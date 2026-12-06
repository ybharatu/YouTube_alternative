import type { CardData } from '@/lib/card';
import { VideoCard, type CardViewSettings } from './VideoCard';

export interface CardFlags {
  feedback: string[];
  saved: boolean;
  liked: boolean;
}

/**
 * The video grid plus CalmCove's explicit end state. There is no infinite feed:
 * when the ranked pool runs out the page says so.
 */
export function FeedGrid({
  cards,
  settings,
  flagsFor,
  emptyTitle = 'Nothing here yet',
  emptyBody,
}: {
  cards: CardData[];
  settings: CardViewSettings;
  flagsFor: (card: CardData) => CardFlags;
  emptyTitle?: string;
  emptyBody?: React.ReactNode;
}) {
  if (cards.length === 0) {
    return (
      <div className="cc-empty" data-testid="feed-empty">
        <h2 style={{ fontSize: 18, margin: '0 0 8px' }}>{emptyTitle}</h2>
        <div style={{ fontSize: 14, maxWidth: 460, margin: '0 auto' }}>{emptyBody}</div>
      </div>
    );
  }
  return (
    <div className="cc-grid" data-testid="feed-grid">
      {cards.map((card) => {
        const flags = flagsFor(card);
        return (
          <VideoCard
            key={card.youtubeId}
            card={card}
            settings={settings}
            feedback={flags.feedback}
            saved={flags.saved}
            liked={flags.liked}
          />
        );
      })}
    </div>
  );
}

/** Shown when the ranked pool is exhausted. */
export function CaughtUp() {
  return (
    <div className="cc-empty" data-testid="caught-up">
      <h2 style={{ fontSize: 18, margin: '0 0 8px' }}>You&apos;re all caught up</h2>
      <p style={{ margin: 0, fontSize: 14 }}>
        That is everything CalmCove could find for you right now. There is no endless feed to scroll.
      </p>
    </div>
  );
}
