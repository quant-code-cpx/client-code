import type { BacktestRunListItem } from 'src/api/backtest';

type TimedRun = Pick<
  BacktestRunListItem,
  'status' | 'durationSeconds' | 'startedAt' | 'createdAt' | 'completedAt'
>;

export function getRunDuration(item: TimedRun, sampledAt: number) {
  if (item.durationSeconds != null) {
    return Number.isFinite(item.durationSeconds) && item.durationSeconds >= 0
      ? item.durationSeconds
      : null;
  }
  const start = Date.parse(item.startedAt ?? item.createdAt);
  const end = item.completedAt
    ? Date.parse(item.completedAt)
    : item.status === 'RUNNING'
      ? sampledAt
      : null;
  if (end == null || !Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return Math.round((end - start) / 1000);
}

export function formatRunDuration(seconds: number | null) {
  if (seconds == null) return '—';
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}min`;
  return `${(seconds / 3600).toFixed(1)}h`;
}
