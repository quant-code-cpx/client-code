import type { Dayjs } from 'dayjs';
import type { StockChartItem } from 'src/api/stock';
import type { TodayTimelineResponse } from 'src/api/stock-realtime';

import { parseTradeDate } from 'src/utils/format-time';
import { getShanghaiMarketTime } from 'src/utils/market-calendar';

import type { MarketKLineData, MarketDataResult } from './market-kline.types';

const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;
const MORNING_OPEN_MINUTES = 9 * 60 + 30;
const MORNING_CLOSE_MINUTES = 11 * 60 + 30;
const AFTERNOON_OPEN_MINUTES = 13 * 60;
const AFTERNOON_CLOSE_MINUTES = 15 * 60 + 30;

export const A_SHARE_TIMELINE_SLOT_COUNT =
  MORNING_CLOSE_MINUTES -
  MORNING_OPEN_MINUTES +
  1 +
  (AFTERNOON_CLOSE_MINUTES - AFTERNOON_OPEN_MINUTES + 1);

function finiteNumber(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return value;
}

export function calculatePriceChange(
  priceValue: unknown,
  preCloseValue: unknown
): { amount: number; percent: number } | null {
  const price = finiteNumber(priceValue);
  const preClose = finiteNumber(preCloseValue);
  if (price == null || price <= 0 || preClose == null || preClose <= 0) return null;

  const amount = price - preClose;
  return { amount, percent: (amount / preClose) * 100 };
}

function shanghaiMidnight(date: Dayjs) {
  return Date.UTC(date.year(), date.month(), date.date()) - SHANGHAI_OFFSET_MS;
}

export function toShanghaiTimestamp(tradeDate: string): number | null {
  const date = parseTradeDate(tradeDate);
  return date ? shanghaiMidnight(date) : null;
}

/** 以后到的有效数据为准，先排序去重，分时累计值再按相邻分钟做差。 */
function chronological<T extends { timestamp: number }>(
  items: T[],
  reconcile?: (earlier: T, later: T) => T
) {
  const unique = new Map<number, T>();
  for (const item of items) {
    const previous = unique.get(item.timestamp);
    unique.set(item.timestamp, previous && reconcile ? reconcile(previous, item) : item);
  }
  return {
    bars: [...unique.values()].sort((a, b) => a.timestamp - b.timestamp),
    duplicateCount: items.length - unique.size,
  };
}

function isValidOhlc(open: number, high: number, low: number, close: number): boolean {
  return high >= Math.max(open, close) && low <= Math.min(open, close) && low <= high;
}

export function aShareTimelineSlotIndex(time: string): number | null {
  const match = time.match(/^(\d{2}):(\d{2})$/);
  if (!match) return null;

  const minutes = Number(match[1]) * 60 + Number(match[2]);
  if (minutes >= MORNING_OPEN_MINUTES && minutes <= MORNING_CLOSE_MINUTES) {
    return minutes - MORNING_OPEN_MINUTES;
  }
  if (minutes >= AFTERNOON_OPEN_MINUTES && minutes <= AFTERNOON_CLOSE_MINUTES) {
    return MORNING_CLOSE_MINUTES - MORNING_OPEN_MINUTES + 1 + minutes - AFTERNOON_OPEN_MINUTES;
  }
  return null;
}

// 引擎对首末数据之外的空白槽逐分钟推算。只修正这些刻度，真实行情时间保持不变。
export function timelineAxisTimestamp(timestamp: number, bars: MarketKLineData[]): number | null {
  const first = bars[0];
  const last = bars.at(-1);
  if (!last || (timestamp >= first.timestamp && timestamp <= last.timestamp)) return timestamp;
  const anchor = timestamp < first.timestamp ? first : last;
  const slot = aShareTimelineSlotIndex(anchor.time ?? '');
  if (slot == null) return timestamp;
  const target = slot + Math.round((timestamp - anchor.timestamp) / 60_000);
  if (target < 0 || target >= A_SHARE_TIMELINE_SLOT_COUNT) return null;

  const morningEnd = MORNING_CLOSE_MINUTES - MORNING_OPEN_MINUTES;
  const breakDuration = (AFTERNOON_OPEN_MINUTES - MORNING_CLOSE_MINUTES - 1) * 60_000;
  if (slot <= morningEnd && target > morningEnd) return timestamp + breakDuration;
  if (slot > morningEnd && target <= morningEnd) return timestamp - breakDuration;
  return timestamp;
}

export function normalizeStockChartItems(items: StockChartItem[]): MarketDataResult {
  const valid: MarketKLineData[] = [];
  let rejectedCount = 0;

  items.forEach((item) => {
    const date = parseTradeDate(item.tradeDate);
    const open = finiteNumber(item.open);
    const high = finiteNumber(item.high);
    const low = finiteNumber(item.low);
    const close = finiteNumber(item.close);

    if (
      date == null ||
      open == null ||
      high == null ||
      low == null ||
      close == null ||
      !isValidOhlc(open, high, low, close)
    ) {
      rejectedCount += 1;
      return;
    }

    const volumeHands = finiteNumber(item.vol);
    const amountThousands = finiteNumber(item.amount);
    const pctChg = finiteNumber(item.pctChg);
    const ma5 = finiteNumber(item.ma5);
    const ma10 = finiteNumber(item.ma10);
    const ma20 = finiteNumber(item.ma20);
    const ma60 = finiteNumber(item.ma60);

    valid.push({
      timestamp: shanghaiMidnight(date),
      tradeDate: date.format('YYYY-MM-DD'),
      open,
      high,
      low,
      close,
      ...(volumeHands == null ? {} : { volume: volumeHands * 100, volumeHands }),
      ...(amountThousands == null ? {} : { turnover: amountThousands * 1000, amountThousands }),
      ...(pctChg == null ? {} : { pctChg }),
      ...(ma5 == null ? {} : { ma5 }),
      ...(ma10 == null ? {} : { ma10 }),
      ...(ma20 == null ? {} : { ma20 }),
      ...(ma60 == null ? {} : { ma60 }),
    });
  });

  return { ...chronological(valid), rejectedCount };
}

export function normalizeTodayTimeline(response: TodayTimelineResponse): MarketDataResult {
  const tradeDate = parseTradeDate(response.date)?.format('YYYY-MM-DD');
  if (!tradeDate) return { bars: [], rejectedCount: response.data.length, duplicateCount: 0 };

  const preClose = finiteNumber(response.preClose);
  let rejectedCount = 0;
  const valid = response.data.filter((point) => {
    if (aShareTimelineSlotIndex(point.time) == null) return false;
    if (!Number.isFinite(point.timestamp) || !Number.isFinite(point.price) || point.price <= 0) {
      rejectedCount += 1;
      return false;
    }
    return true;
  });
  // 同一分钟可能只更正量或额，非有限的累计值不能覆盖这分钟已收到的有效值。
  const { bars: points, duplicateCount } = chronological(valid, (earlier, later) => ({
    ...later,
    volume: finiteNumber(later.volume) ?? earlier.volume,
    amount: finiteNumber(later.amount) ?? earlier.amount,
  }));
  const bars = points.map((point, index) => {
    const previous = points[index - 1];
    const price = point.price;
    const avgPrice = finiteNumber(point.avgPrice);
    const volume = periodDelta(point.volume, previous?.volume, index);
    const turnover = periodDelta(point.amount, previous?.amount, index);
    return {
      timestamp: point.timestamp,
      tradeDate,
      time: point.time,
      open: price,
      high: price,
      low: price,
      close: price,
      ...(volume == null ? {} : { volume, volumeHands: volume / 100 }),
      ...(turnover == null ? {} : { turnover, amountThousands: turnover / 1000 }),
      ...(preClose == null ? {} : { preClose }),
      ...(avgPrice == null ? {} : { avgPrice }),
    };
  });

  return { bars, rejectedCount, duplicateCount };
}

function periodDelta(current: number, previous: number | undefined, index: number) {
  if (!Number.isFinite(current)) return null;
  if (index === 0) return 0;
  if (previous == null || !Number.isFinite(previous)) return null;
  return Math.max(0, current - previous);
}

export function mergeMarketBars(
  current: MarketKLineData[],
  incoming: MarketKLineData[]
): MarketKLineData[] {
  return chronological([...current, ...incoming]).bars;
}

export function previousShanghaiTradeDate(timestamp: number): string {
  const shifted = new Date(timestamp + SHANGHAI_OFFSET_MS);
  shifted.setUTCDate(shifted.getUTCDate() - 1);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${year}${month}${day}`;
}

export function isAShareTradingSession(now = new Date()): boolean {
  const { minutes, isTradingDay } = getShanghaiMarketTime(now);
  if (isTradingDay === false) return false;

  return (
    (minutes >= MORNING_OPEN_MINUTES && minutes <= MORNING_CLOSE_MINUTES) ||
    (minutes >= AFTERNOON_OPEN_MINUTES && minutes <= AFTERNOON_CLOSE_MINUTES)
  );
}
