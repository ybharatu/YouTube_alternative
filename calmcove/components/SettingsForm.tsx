'use client';

import { useActionState } from 'react';
import { updateSettingsAction, type ActionState } from '@/lib/actions';

const INITIAL: ActionState = { ok: false };

export interface SettingsFormValues {
  strictness: string;
  exploreShare: number;
  perChannelCap: number;
  perTopicCap: number;
  newsAllowancePerDay: number;
  hideViewCounts: boolean;
  hideLikeCounts: boolean;
  showComments: boolean;
  autoplay: boolean;
  dailyReminderMinutes: number | null;
  toxicityCheckEnabled: boolean;
  llmClassifierEnabled: boolean;
}

const STRICTNESS: Array<{ id: string; label: string; description: string }> = [
  {
    id: 'relaxed',
    label: 'Relaxed',
    description: 'Gentlest filtering. Outrage, fear and clickbait wording only lightly lowers a video.',
  },
  {
    id: 'balanced',
    label: 'Balanced',
    description: 'CalmCove\u2019s default. Penalties apply at face value; a little friction is enough to demote a video.',
  },
  {
    id: 'strict',
    label: 'Strict',
    description: 'All calm penalties are multiplied by about 1.55, so anything hinting at conflict or hype drops hard.',
  },
];

function Checkbox({
  name, label, hint, defaultChecked, disabled, testId,
}: {
  name: string;
  label: string;
  hint: string;
  defaultChecked: boolean;
  disabled?: boolean;
  testId?: string;
}) {
  return (
    <div className="cc-field">
      <label htmlFor={name} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input
          id={name}
          name={name}
          type="checkbox"
          defaultChecked={defaultChecked}
          disabled={disabled}
          data-testid={testId}
        />
        {label}
      </label>
      <span className="cc-field__hint">{hint}</span>
    </div>
  );
}

/**
 * The single settings form. `updateSettingsAction` has the
 * `(prevState, formData)` signature, so it can only be wired through
 * `useActionState` — a client component is therefore required.
 *
 * Every value is seeded from `getSettings(user.id)` on the server, so what the
 * form shows is what the ranker is actually using.
 */
export function SettingsForm({
  current,
  llmAvailable,
}: {
  current: SettingsFormValues;
  llmAvailable: boolean;
}) {
  const [state, formAction, pending] = useActionState(updateSettingsAction, INITIAL);

  return (
    <form action={formAction} data-testid="settings-form">
      <section className="cc-panel" style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 16, margin: '0 0 4px' }}>Strictness</h2>
        <p className="cc-field__hint" style={{ margin: '0 0 12px' }}>
          Strictness scales every calm penalty at once. It never changes which videos exist — only
          how strongly CalmCove demotes the loud ones.
        </p>
        <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
          <legend className="cc-field__hint" style={{ marginBottom: 8 }}>Filter level</legend>
          <div style={{ display: 'grid', gap: 10 }}>
            {STRICTNESS.map((level) => (
              <label
                key={level.id}
                htmlFor={`strictness-${level.id}`}
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'auto minmax(0, 1fr)',
                  gap: 10,
                  alignItems: 'start',
                  border: '1px solid var(--cc-border)',
                  borderRadius: 10,
                  padding: '10px 12px',
                  cursor: 'pointer',
                }}
              >
                <input
                  id={`strictness-${level.id}`}
                  name="strictness"
                  type="radio"
                  value={level.id}
                  defaultChecked={current.strictness === level.id}
                  style={{ marginTop: 3 }}
                />
                <span>
                  <strong style={{ fontSize: 14 }}>{level.label}</strong>
                  <span className="cc-field__hint" style={{ display: 'block' }}>{level.description}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      </section>

      <section className="cc-panel" style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 16, margin: '0 0 12px' }}>Feed shaping</h2>

        <div className="cc-field">
          <label htmlFor="exploreShare">Exploration share — {Math.round(current.exploreShare * 100)}% currently saved</label>
          <input
            id="exploreShare"
            name="exploreShare"
            type="number"
            min={0}
            max={50}
            step={1}
            defaultValue={Math.round(current.exploreShare * 100)}
            data-testid="explore-share"
          />
          <span className="cc-field__hint">
            Percentage of each page (0–50) reserved for videos outside your recent topics.
          </span>
        </div>

        <div className="cc-field">
          <label htmlFor="perChannelCap">Per-channel cap</label>
          <input
            id="perChannelCap"
            name="perChannelCap"
            type="number"
            min={1}
            max={10}
            defaultValue={current.perChannelCap}
            data-testid="per-channel-cap"
          />
          <span className="cc-field__hint">Maximum videos from one channel per page (1–10).</span>
        </div>

        <div className="cc-field">
          <label htmlFor="perTopicCap">Per-topic cap</label>
          <input
            id="perTopicCap"
            name="perTopicCap"
            type="number"
            min={1}
            max={10}
            defaultValue={current.perTopicCap}
            data-testid="per-topic-cap"
          />
          <span className="cc-field__hint">Maximum videos on one topic per page (1–10).</span>
        </div>

        <div className="cc-field">
          <label htmlFor="newsAllowancePerDay">News / &ldquo;stay informed&rdquo; allowance per day</label>
          <input
            id="newsAllowancePerDay"
            name="newsAllowancePerDay"
            type="number"
            min={0}
            max={20}
            defaultValue={current.newsAllowancePerDay}
            data-testid="news-allowance"
          />
          <span className="cc-field__hint">
            How many news, politics or true-crime items may still surface each day (0–20). Set it to 0
            to keep them out entirely.
          </span>
        </div>
      </section>

      <section className="cc-panel" style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 16, margin: '0 0 12px' }}>What you see</h2>

        <Checkbox
          name="hideViewCounts"
          label="Hide view counts"
          hint="Removes the “N views” line from every card and the watch page."
          defaultChecked={current.hideViewCounts}
          testId="hide-view-counts"
        />
        <Checkbox
          name="hideLikeCounts"
          label="Hide like counts"
          hint="Removes like totals wherever CalmCove would otherwise show them."
          defaultChecked={current.hideLikeCounts}
          testId="hide-like-counts"
        />
        <Checkbox
          name="showComments"
          label="Show comments"
          hint="Comments are off by default: they are the least calm part of any video page."
          defaultChecked={current.showComments}
          testId="show-comments"
        />
        <Checkbox
          name="autoplay"
          label="Autoplay the next video"
          hint="Off by default. When off, the next video only starts if you press play."
          defaultChecked={current.autoplay}
          testId="autoplay"
        />

        <div className="cc-field">
          <label htmlFor="dailyReminderMinutes">Daily watch-time reminder (minutes)</label>
          <input
            id="dailyReminderMinutes"
            name="dailyReminderMinutes"
            type="number"
            min={5}
            max={600}
            defaultValue={current.dailyReminderMinutes ?? ''}
            placeholder="Off"
            data-testid="daily-reminder"
          />
          <span className="cc-field__hint">
            Leave this empty to turn the reminder off. Otherwise it must be between 5 and 600 minutes.
          </span>
        </div>
      </section>

      <section className="cc-panel" style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 16, margin: '0 0 4px' }}>Optional analysis</h2>
        <p className="cc-field__hint" style={{ margin: '0 0 12px' }}>
          Both extras are off by default and both are best-effort heuristics, not moderation.
        </p>

        <Checkbox
          name="toxicityCheckEnabled"
          label="Comment toxicity check"
          hint="Samples comment text for hostility before ranking. Off by default; adds API cost when on."
          defaultChecked={current.toxicityCheckEnabled}
          testId="toxicity-check"
        />

        <div className="cc-field">
          <label htmlFor="llmClassifierEnabled" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              id="llmClassifierEnabled"
              name="llmClassifierEnabled"
              type="checkbox"
              defaultChecked={llmAvailable && current.llmClassifierEnabled}
              disabled={!llmAvailable}
              data-testid="llm-classifier"
            />
            LLM classifier
          </label>
          <span className="cc-field__hint">
            {llmAvailable
              ? 'Asks a language model to score each candidate. Off by default.'
              : 'Disabled: no CALMCOVE_LLM_API_KEY is set on this server, so this switch cannot be turned on. Add the key to the environment and restart to enable it.'}
          </span>
        </div>
      </section>

      {state.error ? (
        <p className="cc-notice cc-notice--error" role="alert" data-testid="settings-error">{state.error}</p>
      ) : null}
      {state.ok && state.message ? (
        <p className="cc-notice cc-notice--info" role="status" data-testid="settings-saved">{state.message}</p>
      ) : null}

      <button type="submit" className="cc-btn cc-btn--primary" disabled={pending} data-testid="save-settings">
        {pending ? 'Saving…' : 'Save settings'}
      </button>
    </form>
  );
}
