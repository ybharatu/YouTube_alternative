/** Formatting helpers shared by server and client components. */

export function formatDuration(seconds: number | null): string | null {
  if (!seconds || seconds <= 0) return null;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatCount(value: number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  if (value < 1000) return String(value);
  if (value < 1_000_000) return `${(value / 1000).toFixed(value < 10_000 ? 1 : 0)}K`;
  if (value < 1_000_000_000) return `${(value / 1_000_000).toFixed(value < 10_000_000 ? 1 : 0)}M`;
  return `${(value / 1_000_000_000).toFixed(1)}B`;
}

export function formatViews(value: number | null | undefined): string | null {
  const c = formatCount(value);
  return c === null ? null : `${c} views`;
}

/** "3 days ago" style. Pure function of the two dates, so it stays testable. */
export function formatRelative(date: Date | string, now = new Date()): string {
  const then = date instanceof Date ? date : new Date(date);
  const seconds = Math.max(0, Math.floor((now.getTime() - then.getTime()) / 1000));
  if (seconds < 60) return 'just now';
  const units: Array<[number, string]> = [
    [60, 'minute'], [3600, 'hour'], [86400, 'day'], [604800, 'week'],
    [2592000, 'month'], [31536000, 'year'],
  ];
  let value = seconds;
  let label = 'second';
  for (let i = 0; i < units.length; i += 1) {
    const [div, name] = units[i];
    const next = units[i + 1];
    if (!next || seconds < next[0]) {
      value = Math.floor(seconds / div);
      label = name;
      break;
    }
  }
  return `${value} ${label}${value === 1 ? '' : 's'} ago`;
}

export function formatClock(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}
