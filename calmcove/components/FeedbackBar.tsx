'use client';

import { useState, useTransition } from 'react';
import { setFeedbackAction } from '@/lib/actions';
import { CloseIcon, HeartHandIcon, StressIcon, TagIcon, UserIcon } from '@/components/icons';

/*
 * Icon-only by design: five labelled buttons under every card was a wall of text.
 * The visible word was never the whole story anyway — each button already had a
 * longer `title` — so the icon carries the meaning and the tooltip and
 * `aria-label` carry the detail. The label is kept in the data rather than
 * dropped, because it is what screen readers and the tooltip announce.
 */
const BUTTONS: Array<{
  kind: 'calming' | 'stressful' | 'not_now' | 'block_channel' | 'block_topic';
  label: string;
  title: string;
  Icon: (props: { size?: number }) => React.ReactElement;
}> = [
  { kind: 'calming', label: 'Felt calming', title: 'Felt calming — tell CalmCove this left you feeling calm', Icon: HeartHandIcon },
  { kind: 'stressful', label: 'Too stressful', title: 'Too stressful — down-rank videos like this', Icon: StressIcon },
  { kind: 'not_now', label: 'Not now', title: 'Not now — hide this video and move on', Icon: CloseIcon },
  { kind: 'block_channel', label: "Don't recommend this channel", title: "Don't recommend this channel — mute it everywhere", Icon: UserIcon },
  { kind: 'block_topic', label: 'Mute this topic', title: 'Mute this topic everywhere', Icon: TagIcon },
];

/**
 * Per-video feedback controls. Every button is a toggle: pressing it again
 * removes the feedback. Changes persist because they are written by a server
 * action, and they change future ranking (see docs/ranking-spec.md).
 */
export function FeedbackBar({
  youtubeId,
  active,
  topic,
  compact = false,
}: {
  youtubeId: string;
  active: string[];
  topic: string | null;
  compact?: boolean;
}) {
  const [pressed, setPressed] = useState<string[]>(active);
  const [pending, startTransition] = useTransition();

  const toggle = (kind: string) => {
    const next = pressed.includes(kind) ? pressed.filter((k) => k !== kind) : [...pressed, kind];
    setPressed(next);
    startTransition(async () => {
      await setFeedbackAction(youtubeId, kind as 'calming');
    });
  };

  const visible = compact ? BUTTONS.slice(0, 3) : BUTTONS;

  return (
    // `display: contents` so these buttons lay out in the caller's action row
    // rather than in a row of their own — the card was rendering two stacked
    // rows of icons, which is the clutter this was meant to remove.
    <div className="cc-feedback" data-testid="feedback-bar" data-pending={pending ? '1' : '0'}>
      {visible.map(({ kind, label, title, Icon }) => {
        const isActive = pressed.includes(kind);
        const disabled = kind === 'block_topic' && !topic;
        return (
          <button
            key={kind}
            type="button"
            className="cc-iconpill"
            title={disabled ? 'This video has no topic label' : title}
            aria-label={label}
            aria-pressed={isActive}
            disabled={disabled}
            data-testid={`feedback-${kind}`}
            onClick={() => toggle(kind)}
          >
            <Icon size={15} />
          </button>
        );
      })}
    </div>
  );
}
