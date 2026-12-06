'use client';

import { useState, useTransition } from 'react';
import { setFeedbackAction } from '@/lib/actions';

const BUTTONS: Array<{ kind: 'calming' | 'stressful' | 'not_now' | 'block_channel' | 'block_topic'; label: string; title: string }> = [
  { kind: 'calming', label: 'Felt calming', title: 'Tell CalmCove this left you feeling calm' },
  { kind: 'stressful', label: 'Too stressful', title: 'Down-rank videos like this' },
  { kind: 'not_now', label: 'Not now', title: 'Hide this video and move on' },
  { kind: 'block_channel', label: "Don't recommend this channel", title: 'Mute this channel everywhere' },
  { kind: 'block_topic', label: 'Mute this topic', title: 'Mute this topic everywhere' },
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
    <div className="cc-card__actions" data-testid="feedback-bar" data-pending={pending ? '1' : '0'}>
      {visible.map((b) => {
        const isActive = pressed.includes(b.kind);
        const disabled = (b.kind === 'block_topic' && !topic);
        return (
          <button
            key={b.kind}
            type="button"
            className="cc-pill"
            title={disabled ? 'This video has no topic label' : b.title}
            aria-pressed={isActive}
            disabled={disabled}
            onClick={() => toggle(b.kind)}
          >
            {b.label}
            {isActive ? ' ✓' : ''}
          </button>
        );
      })}
      {compact ? null : <span className="cc-field__hint">Feedback changes what CalmCove shows you next.</span>}
    </div>
  );
}
