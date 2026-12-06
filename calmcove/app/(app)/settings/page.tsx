import Link from 'next/link';
import { SettingsForm } from '@/components/SettingsForm';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { getSettings } from '@/lib/user-context';
import {
  addInterestAction,
  addMuteAction,
  removeInterestAction,
  removeMuteAction,
} from '@/lib/actions';
import { InfoIcon } from '@/components/icons';

export const dynamic = 'force-dynamic';

const MUTE_LABELS: Record<string, string> = {
  topic: 'Muted topics',
  keyword: 'Muted keywords',
  channel: 'Muted channels',
};

const MUTE_HINTS: Record<string, string> = {
  topic: 'Any video whose topic label matches is removed before ranking.',
  keyword: 'Matched against titles, descriptions and tags; case-insensitive.',
  channel: 'Every upload from this channel id is removed before ranking.',
};

/**
 * Settings. The controls themselves are a client component because
 * `updateSettingsAction` uses the `(prevState, formData)` signature; the current
 * values come from `getSettings(user.id)` here on the server.
 */
export default async function SettingsPage() {
  const user = await requireUser('/settings');
  const [settingsRow, interests, mutes] = await Promise.all([
    getSettings(user.id),
    prisma.interest.findMany({ where: { userId: user.id }, orderBy: { weight: 'desc' } }),
    prisma.mute.findMany({ where: { userId: user.id }, orderBy: [{ kind: 'asc' }, { value: 'asc' }] }),
  ]);

  const llmAvailable = Boolean(process.env.CALMCOVE_LLM_API_KEY);
  const muteGroups = ['topic', 'keyword', 'channel'].map((kind) => ({
    kind,
    rows: mutes.filter((m) => m.kind === kind),
  }));

  return (
    <div className="cc-page cc-page--narrow">
      <h1 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 4px' }}>Settings</h1>
      <p className="cc-field__hint" style={{ margin: '0 0 20px' }}>
        These are the exact knobs the calm ranker reads. Nothing here is a suggestion: the values on
        this page are what <code>getSettings(user.id)</code> returns right now, and saving rewrites
        them immediately.
      </p>

      <SettingsForm
        llmAvailable={llmAvailable}
        current={{
          strictness: settingsRow.strictness,
          exploreShare: settingsRow.exploreShare,
          perChannelCap: settingsRow.perChannelCap,
          perTopicCap: settingsRow.perTopicCap,
          newsAllowancePerDay: settingsRow.newsAllowancePerDay,
          hideViewCounts: settingsRow.hideViewCounts,
          hideLikeCounts: settingsRow.hideLikeCounts,
          showComments: settingsRow.showComments,
          autoplay: settingsRow.autoplay,
          dailyReminderMinutes: settingsRow.dailyReminderMinutes,
          toxicityCheckEnabled: settingsRow.toxicityCheckEnabled,
          llmClassifierEnabled: settingsRow.llmClassifierEnabled,
        }}
      />

      <section className="cc-panel" style={{ marginTop: 28 }} data-testid="interests-panel">
        <h2 style={{ fontSize: 16, margin: '0 0 4px' }}>Interest topics</h2>
        <p className="cc-field__hint" style={{ margin: '0 0 12px' }}>
          Interests seed the cheap category charts and get a nudge in relevance. Each one also
          becomes a topic chip on your home feed.
        </p>

        {interests.length === 0 ? (
          <p className="cc-field__hint" style={{ margin: '0 0 12px' }}>
            No interests yet. CalmCove will fall back to your subscriptions and the category charts.
          </p>
        ) : (
          <ul style={{ listStyle: 'none', margin: '0 0 14px', padding: 0, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {interests.map((interest) => (
              <li key={interest.id}>
                <form action={removeInterestAction} style={{ display: 'inline-flex' }}>
                  <input type="hidden" name="id" value={interest.id} />
                  <button
                    type="submit"
                    className="cc-chip"
                    aria-pressed="true"
                    title={`Remove “${interest.topic}” (weight ${interest.weight.toFixed(1)})`}
                    data-testid={`remove-interest-${interest.topic}`}
                    style={{ gap: 6 }}
                  >
                    {interest.topic}
                    <span aria-hidden="true" style={{ opacity: 0.7 }}>×</span>
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}

        <form action={addInterestAction} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="cc-field" style={{ marginBottom: 0, flex: '1 1 220px' }}>
            <label htmlFor="interest-topic">Add interest topics</label>
            <input
              id="interest-topic"
              name="topic"
              type="text"
              maxLength={400}
              placeholder="pottery, birdwatching, woodwork"
              required
              data-testid="interest-input"
            />
            <span className="cc-field__hint">
              Separate several with commas and they are all added at once. Adding a topic you
              already follow raises its weight slightly.
            </span>
          </div>
          <button type="submit" className="cc-btn" data-testid="add-interest">Add topics</button>
        </form>
      </section>

      <section className="cc-panel" style={{ marginTop: 20 }} data-testid="mutes-panel">
        <h2 style={{ fontSize: 16, margin: '0 0 4px' }}>Muted topics, keywords and channels</h2>
        <p className="cc-field__hint" style={{ margin: '0 0 16px' }}>
          Mutes are the hard filter: matching candidates are removed before scoring, so they never
          appear in your feed, search results or up-next list.
        </p>

        {muteGroups.map((group) => (
          <div key={group.kind} style={{ marginBottom: 18 }}>
            <h3 style={{ fontSize: 13, margin: '0 0 2px' }}>{MUTE_LABELS[group.kind]}</h3>
            <p className="cc-field__hint" style={{ margin: '0 0 8px' }}>{MUTE_HINTS[group.kind]}</p>

            {group.rows.length === 0 ? (
              <p className="cc-field__hint" style={{ margin: '0 0 8px' }}>Nothing muted here.</p>
            ) : (
              <ul style={{ listStyle: 'none', margin: '0 0 10px', padding: 0, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {group.rows.map((mute) => (
                  <li key={mute.id}>
                    <form action={removeMuteAction} style={{ display: 'inline-flex' }}>
                      <input type="hidden" name="id" value={mute.id} />
                      <button
                        type="submit"
                        className="cc-pill"
                        aria-pressed="true"
                        title={`Unmute “${mute.value}”`}
                        data-testid={`remove-mute-${mute.kind}`}
                      >
                        {mute.value} <span aria-hidden="true">×</span>
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}

            <form action={addMuteAction} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <input type="hidden" name="kind" value={group.kind} />
              <div className="cc-field" style={{ marginBottom: 0, flex: '1 1 220px' }}>
                <label htmlFor={`mute-${group.kind}`}>Add muted {group.kind}s</label>
                <input
                  id={`mute-${group.kind}`}
                  name="value"
                  type="text"
                  maxLength={400}
                  placeholder={
                    group.kind === 'channel'
                      ? 'UCxxxxxxxxxxxxxxxxxxxxxx, UCyyyyyyyyyyyyyyyyyyyyyy'
                      : group.kind === 'topic'
                        ? 'politics, gambling'
                        : 'shocking, you won\'t believe'
                  }
                  required
                  data-testid={`mute-input-${group.kind}`}
                />
                <span className="cc-field__hint">
                  Separate several with commas — they are all muted at once. Duplicates are ignored.
                </span>
              </div>
              <button type="submit" className="cc-btn" data-testid={`add-mute-${group.kind}`}>
                Mute {group.kind}s
              </button>
            </form>
          </div>
        ))}
      </section>

      <p className="cc-field__hint" style={{ marginTop: 20, display: 'flex', gap: 6, alignItems: 'flex-start' }}>
        <InfoIcon size={14} />
        <span>
          CalmCove is a heuristic filter, not mental-health treatment or advice. Looking for your saved
          videos? They live in <Link href="/playlists" style={{ color: 'var(--cc-accent)' }}>Playlists</Link>,
          and everything you have watched is in <Link href="/feed/history" style={{ color: 'var(--cc-accent)' }}>History</Link>.
        </span>
      </p>
    </div>
  );
}
