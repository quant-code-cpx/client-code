import type { WalkForwardWindow, WalkForwardRunDetail } from 'src/api/backtest';

// ----------------------------------------------------------------------

export type RobustnessLevel = 'GREEN' | 'YELLOW' | 'RED' | 'UNKNOWN';

export type RobustnessStats = {
  wfe: number | null;
  wfeEstimated: boolean;
  negativeWindowCount: number;
  negativeWindowRate: number | null;
  degradation: number | null;
  level: RobustnessLevel;
};

export type WindowPreviewItem = {
  windowIndex: number;
  isStartDate: string;
  isEndDate: string;
  oosStartDate: string;
  oosEndDate: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function formatCompactDate(value: string | null | undefined): string {
  if (!value) return '—';
  if (/^\d{8}$/.test(value)) {
    return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
  }
  return value;
}

export function toCompactDate(value: Date): string {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}${month}${day}`;
}

export function parseAnyDate(value: string): Date | null {
  if (!value) return null;
  const normalized = /^\d{8}$/.test(value)
    ? `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`
    : value;
  const date = new Date(`${normalized}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function addDays(value: Date, days: number): Date {
  return new Date(value.getTime() + days * DAY_MS);
}

function diffDays(left: Date, right: Date): number {
  return Math.floor((right.getTime() - left.getTime()) / DAY_MS);
}

export function generateWalkForwardWindowPreview(query: {
  fullStartDate: string;
  fullEndDate: string;
  inSampleDays: number;
  outOfSampleDays: number;
  stepDays: number;
}): WindowPreviewItem[] {
  const start = parseAnyDate(query.fullStartDate);
  const end = parseAnyDate(query.fullEndDate);
  const inSampleDays = Math.max(1, Math.floor(query.inSampleDays));
  const outOfSampleDays = Math.max(1, Math.floor(query.outOfSampleDays));
  const stepDays = Math.max(1, Math.floor(query.stepDays));

  if (!start || !end || end <= start) return [];

  const windows: WindowPreviewItem[] = [];
  let cursor = start;
  let index = 0;

  while (cursor <= end) {
    const isStart = cursor;
    const isEnd = addDays(isStart, inSampleDays - 1);
    const oosStart = addDays(isEnd, 1);
    const oosEnd = addDays(oosStart, outOfSampleDays - 1);

    if (oosEnd > end) break;

    windows.push({
      windowIndex: index,
      isStartDate: toCompactDate(isStart),
      isEndDate: toCompactDate(isEnd),
      oosStartDate: toCompactDate(oosStart),
      oosEndDate: toCompactDate(oosEnd),
    });

    cursor = addDays(cursor, stepDays);
    index += 1;
  }

  return windows;
}

export function estimateCalendarCoverageDays(startDate: string, endDate: string): number | null {
  const start = parseAnyDate(startDate);
  const end = parseAnyDate(endDate);
  if (!start || !end || end < start) return null;
  return diffDays(start, end) + 1;
}

export function getEnabledParamKeys(windows: WalkForwardWindow[]): string[] {
  const keys = new Set<string>();
  windows.forEach((window) => {
    Object.keys(window.optimizedParams ?? {}).forEach((key) => keys.add(key));
  });
  return Array.from(keys).sort((a, b) => a.localeCompare(b));
}

// 服务端单窗是区间收益。只比较同一窗口内的有效配对，统一为 30 个自然日的等效收益。
function comparableReturns(detail: WalkForwardRunDetail) {
  const { inSampleDays, outOfSampleDays } = detail;
  if (!(inSampleDays > 0 && outOfSampleDays > 0)) return null;
  let count = 0;
  let inSample = 0;
  let outOfSample = 0;
  for (const { isReturn, oosReturn, status } of detail.windows) {
    if (
      status === 'FAILED' ||
      !isFiniteNumber(isReturn) ||
      !isFiniteNumber(oosReturn) ||
      isReturn < -1 ||
      oosReturn < -1
    )
      continue;
    count += 1;
    inSample += (1 + isReturn) ** (30 / inSampleDays) - 1;
    outOfSample += (1 + oosReturn) ** (30 / outOfSampleDays) - 1;
  }
  return count ? { inSample: inSample / count, outOfSample: outOfSample / count } : null;
}

export function computeWalkForwardWfe(detail: WalkForwardRunDetail): {
  value: number | null;
  estimated: boolean;
} {
  if (isFiniteNumber(detail.wfe)) return { value: detail.wfe, estimated: false };

  const pair = comparableReturns(detail);
  return {
    value: pair && pair.inSample > 0.000001 ? pair.outOfSample / pair.inSample : null,
    estimated: true,
  };
}

export function computeRobustnessStats(detail: WalkForwardRunDetail): RobustnessStats {
  const { value: wfe, estimated } = computeWalkForwardWfe(detail);
  const completedWindows = detail.windows.filter(
    (item) => item.status !== 'FAILED' && isFiniteNumber(item.oosReturn)
  );
  const negativeWindowCount = completedWindows.filter(
    (item) => item.oosReturn !== null && item.oosReturn < 0
  ).length;
  const negativeWindowRate =
    completedWindows.length > 0 ? negativeWindowCount / completedWindows.length : null;
  const pair = comparableReturns(detail);
  const degradation = pair ? pair.inSample - pair.outOfSample : null;
  const sharpe = detail.oosSharpeRatio;

  let level: RobustnessLevel = 'RED';
  if (wfe === null || negativeWindowRate === null || !isFiniteNumber(sharpe)) {
    level = 'UNKNOWN';
  } else if (wfe >= 0.7 && negativeWindowRate <= 0.3 && sharpe >= 1) {
    level = 'GREEN';
  } else if (wfe >= 0.5 && negativeWindowRate <= 0.5 && sharpe >= 0) {
    level = 'YELLOW';
  }

  return {
    wfe,
    wfeEstimated: estimated,
    negativeWindowCount,
    negativeWindowRate,
    degradation,
    level: detail.robustnessLevel ?? level,
  };
}

export function robustnessLabel(level: RobustnessLevel): string {
  if (level === 'GREEN') return '健壮';
  if (level === 'YELLOW') return '需复核';
  return level === 'UNKNOWN' ? '样本不足，暂不评级' : '高风险';
}

export function robustnessColor(level: RobustnessLevel): 'success' | 'warning' | 'error' | 'info' {
  if (level === 'GREEN') return 'success';
  if (level === 'YELLOW') return 'warning';
  return level === 'UNKNOWN' ? 'info' : 'error';
}

export function formatPercentValue(value: number | null | undefined, digits = 2): string {
  if (!isFiniteNumber(value)) return '—';
  return `${value >= 0 ? '+' : ''}${(value * 100).toFixed(digits)}%`;
}

export function formatNumberValue(value: number | null | undefined, digits = 2): string {
  if (!isFiniteNumber(value)) return '—';
  return value.toFixed(digits);
}

export function computeTotalParamCombinations(
  space: Record<
    string,
    { type: 'range' | 'enum'; min?: number; max?: number; step?: number; values?: unknown[] }
  >
): number {
  const items = Object.values(space);
  if (items.length === 0) return 0;

  return items.reduce((total, item) => {
    if (item.type === 'enum') return total * Math.max(1, item.values?.length ?? 0);
    const min = item.min ?? 0;
    const max = item.max ?? min;
    const step = item.step && item.step > 0 ? item.step : 1;
    return total * Math.max(1, Math.floor((max - min) / step) + 1);
  }, 1);
}
