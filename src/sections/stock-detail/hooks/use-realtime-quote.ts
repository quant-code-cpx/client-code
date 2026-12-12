import { useState, useEffect } from 'react';

import { getShanghaiMarketTime } from 'src/utils/market-calendar';

import { fetchSimpleQuote } from 'src/api/stock-realtime';

// ----------------------------------------------------------------------
// 浏览器端实时行情轮询 Hook（best-effort，失败静默降级到快照）
// ----------------------------------------------------------------------

const REFRESH_MS = 15_000;
const STALE_MS = 35_000;
const SESSION_TICK_MS = 5_000;
const MORNING_OPEN = 9 * 60 + 30;
const MORNING_CLOSE = 11 * 60 + 30;
const AFTERNOON_OPEN = 13 * 60;
const AFTERNOON_CLOSE = 15 * 60;

type MarketSession = 'open' | 'lunch' | 'closed';

export type RealtimeQuote = {
  price: number;
  change: number;
  changePercent: number;
};

export type UseRealtimeQuoteResult = {
  /** 实时报价；尚未取到或非交易时段为 null */
  quote: RealtimeQuote | null;
  /** 最近一次成功取数的本地时间戳（毫秒） */
  dataTime: number | null;
  /** 当前市场时段 */
  session: MarketSession;
  /** 是否处于实时（交易时段 + 已取到数据） */
  isLive: boolean;
  /** 实时数据是否已超过容忍间隔仍未刷新 */
  isStale: boolean;
};

function getMarketSession(now: number): { session: MarketSession; period: string | null } {
  const { minutes, tradeDate, isTradingDay } = getShanghaiMarketTime(now);
  // 尚无对应年度休市表时，工作日仍尝试实时取数，失败回到快照。
  if (isTradingDay !== false) {
    if (minutes >= MORNING_OPEN && minutes <= MORNING_CLOSE) {
      return { session: 'open', period: tradeDate + '-am' };
    }
    if (minutes > MORNING_CLOSE && minutes < AFTERNOON_OPEN) {
      return { session: 'lunch', period: null };
    }
    // 头部使用常规交易时段，分时图另包含盘后定价交易。
    if (minutes >= AFTERNOON_OPEN && minutes <= AFTERNOON_CLOSE) {
      return { session: 'open', period: tradeDate + '-pm' };
    }
  }
  return { session: 'closed', period: null };
}

type ReceivedQuote = {
  tsCode: string;
  period: string;
  quote: RealtimeQuote;
  dataTime: number;
};

export function useRealtimeQuote(tsCode: string): UseRealtimeQuoteResult {
  const [received, setReceived] = useState<ReceivedQuote | null>(null);
  const [tick, setTick] = useState(() => Date.now());
  const { session, period } = getMarketSession(tick);

  // 即使尚未开盘也要检查时段。后台标签页恢复后先校准时钟。
  useEffect(() => {
    const updateClock = () => setTick(Date.now());
    const timer = setInterval(updateClock, SESSION_TICK_MS);
    document.addEventListener('visibilitychange', updateClock);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', updateClock);
    };
  }, []);

  useEffect(() => {
    setReceived(null);
    if (!tsCode || !period) return undefined;

    let cancelled = false;
    let pending = false;
    const load = async () => {
      if (pending || getMarketSession(Date.now()).period !== period) return;
      pending = true;
      try {
        const q = await fetchSimpleQuote(tsCode);
        const dataTime = Date.now();
        if (!q || cancelled || getMarketSession(dataTime).period !== period) return;
        if (Number.isFinite(q.price) && q.price > 0) {
          const { price, change, changePercent } = q;
          setReceived({ tsCode, period, quote: { price, change, changePercent }, dataTime });
        }
      } catch {
        // 短暂失败保留最近一次结果，由超时标记提示延迟。
      } finally {
        pending = false;
      }
    };

    void load();
    const refreshTimer = setInterval(() => void load(), REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(refreshTimer);
    };
  }, [period, tsCode]);

  const current = received?.tsCode === tsCode && received.period === period ? received : null;
  return {
    quote: current?.quote ?? null,
    dataTime: current?.dataTime ?? null,
    session,
    isLive: current !== null,
    isStale: current !== null && tick - current.dataTime > STALE_MS,
  };
}
