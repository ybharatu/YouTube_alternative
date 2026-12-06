'use client';

import { useState } from 'react';
import type { ScoreFactor } from '@/lib/rank';

/**
 * "Why this video?" — shows the exact components behind a recommendation.
 * The numbers come straight from the ranking module, so the panel cannot drift
 * from the algorithm.
 */
export function WhyPanel({
  title,
  score,
  relevance,
  calm,
  freshness,
  factors,
  isExploration,
}: {
  title: string;
  score: number;
  relevance: number;
  calm: number;
  freshness: number;
  factors: ScoreFactor[];
  isExploration: boolean;
}) {
  const [open, setOpen] = useState(false);
  const pct = (n: number) => `${Math.round(n * 100)}%`;

  return (
    <div>
      <button
        type="button"
        className="cc-pill"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        data-testid="why-toggle"
      >
        Why this video?
      </button>
      {open ? (
        <div className="cc-panel" style={{ marginTop: 8 }} data-testid="why-panel">
          <p style={{ margin: '0 0 8px', fontWeight: 600 }}>{title}</p>
          <p style={{ margin: '0 0 10px', color: 'var(--cc-text-secondary)', fontSize: 12 }}>
            Final score = relevance × calm × freshness = {pct(relevance)} × {pct(calm)} × {pct(freshness)} = {score.toFixed(4)}
          </p>
          {isExploration ? (
            <p style={{ margin: '0 0 10px', fontSize: 12, color: 'var(--cc-accent-strong)' }}>
              This one is here on purpose: it is outside the topics you usually watch.
            </p>
          ) : null}
          <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 6 }}>
            {factors.map((f, i) => (
              <li key={`${f.code}-${i}`} style={{ display: 'flex', gap: 8, fontSize: 12, alignItems: 'baseline' }}>
                <span
                  style={{
                    minWidth: 52,
                    fontWeight: 600,
                    color: f.delta < 0 ? 'var(--cc-danger)' : 'var(--cc-accent-strong)',
                  }}
                >
                  {f.delta > 0 ? '+' : ''}{f.delta.toFixed(3)}
                </span>
                <span>
                  {f.label}
                  {f.detail ? <span style={{ color: 'var(--cc-text-secondary)' }}> — {f.detail}</span> : null}
                </span>
              </li>
            ))}
          </ul>
          <p style={{ margin: '10px 0 0', fontSize: 11, color: 'var(--cc-text-secondary)' }}>
            CalmCove is a heuristic filter, not mental-health treatment or advice.
          </p>
        </div>
      ) : null}
    </div>
  );
}
