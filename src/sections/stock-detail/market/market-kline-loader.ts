import type { DataLoader, Chart as KLineChartInstance } from 'klinecharts';

import { stockDetailApi } from 'src/api/stock';
import { fetchTodayTimeline } from 'src/api/stock-realtime';

import {
  isAShareTradingSession,
  normalizeTodayTimeline,
  normalizeStockChartItems,
  previousShanghaiTradeDate,
} from './market-kline-data';
import {
  MARKET_KLINE_PERIOD_MAP,
  MARKET_KLINE_INITIAL_LIMIT,
  MARKET_KLINE_FORWARD_LIMIT,
  getMarketKlineErrorMessage,
  MARKET_TIMELINE_REFRESH_MS,
} from './market-kline-runtime';

import type {
  MarketPeriod,
  MarketKLineData,
  MarketDataResult,
  MarketAdjustType,
  MarketChartStatus,
} from './market-kline.types';

type LoaderOptions = {
  chart: KLineChartInstance;
  getConfig: () => { tsCode: string; period: MarketPeriod; adjustType: MarketAdjustType };
  onBars: (data: MarketDataResult, type: 'init' | 'forward' | 'update') => void;
  onError: (
    message: string,
    status: Extract<MarketChartStatus, 'error' | 'partial' | 'stale'>
  ) => void;
};

// KLineCharts 增量回调只能修改末点或追加新点。更早的更正、跨日和首载恢复需整批重置。
function canAppend(previous: MarketKLineData[], next: MarketKLineData[]) {
  const last = previous.length - 1;
  if (last < 0 || previous[last].timestamp !== next[last]?.timestamp) return false;
  return previous.every((bar, index) => {
    const current = next[index];
    return (
      bar.timestamp === current.timestamp &&
      bar.tradeDate === current.tradeDate &&
      (index === last ||
        (bar.close === current.close &&
          bar.avgPrice === current.avgPrice &&
          bar.volume === current.volume &&
          bar.turnover === current.turnover &&
          bar.preClose === current.preClose))
    );
  });
}

export function createMarketKlineLoader({ chart, getConfig, onBars, onError }: LoaderOptions) {
  let generation = 0;
  let timer: ReturnType<typeof setInterval> | undefined;
  let replacement: MarketDataResult | undefined;

  const stop = () => {
    generation += 1;
    clearInterval(timer);
    timer = undefined;
  };

  const loader: DataLoader = {
    getBars: async ({ type, timestamp, period, symbol, callback }) => {
      const { tsCode, period: activePeriod, adjustType } = getConfig();
      const version = generation;
      // 同一次更新既换股票又换周期时，setSymbol 会先用旧周期触发一次初始化。
      if (symbol.ticker !== tsCode || period.type !== MARKET_KLINE_PERIOD_MAP[activePeriod].type)
        return;
      if (type === 'backward' || type === 'update' || (activePeriod === 'T' && type !== 'init')) {
        callback([], false);
        return;
      }

      try {
        if (activePeriod === 'T') {
          const data = replacement ?? normalizeTodayTimeline(await fetchTodayTimeline(tsCode));
          if (version !== generation) return;
          replacement = undefined;
          // 引擎会原地修改数组，React 持有独立快照。
          callback([...data.bars], false);
          onBars(data, 'init');
          return;
        }

        const limit = type === 'init' ? MARKET_KLINE_INITIAL_LIMIT : MARKET_KLINE_FORWARD_LIMIT;
        const response = await stockDetailApi.chart({
          tsCode,
          period: activePeriod,
          adjustType,
          limit,
          ...(type === 'forward' && timestamp != null
            ? { endDate: previousShanghaiTradeDate(timestamp) }
            : {}),
        });
        if (version !== generation) return;
        const data = normalizeStockChartItems(response.items);
        callback(data.bars, {
          backward: false,
          forward: response.hasMore ?? response.items.length >= limit,
        });
        onBars(data, type);
      } catch (error) {
        if (version !== generation) return;
        callback([], false);
        const fallback = activePeriod === 'T' ? '获取分时数据失败' : '获取 K 线数据失败';
        onError(getMarketKlineErrorMessage(error, fallback), type === 'init' ? 'error' : 'partial');
      }
    },

    subscribeBar: ({ callback }) => {
      const { period, tsCode } = getConfig();
      if (period !== 'T') return;

      const version = generation;
      let pending = false;
      const refresh = async () => {
        if (pending || version !== generation || !isAShareTradingSession()) return;
        pending = true;
        try {
          const response = await fetchTodayTimeline(tsCode);
          if (version !== generation) return;
          const data = normalizeTodayTimeline(response);
          const previous = chart.getDataList() as MarketKLineData[];
          if (data.bars.length === 0) {
            if (previous.length) onError('分时刷新暂无数据，当前展示最近一次成功数据', 'stale');
            return;
          }
          if (!canAppend(previous, data.bars)) {
            // resetData 会重新调用 getBars，直接交付刚拿到的快照，无需再次访问行情源。
            replacement = data;
            chart.resetData();
            return;
          }
          for (const bar of data.bars.slice(previous.length - 1)) callback(bar);
          onBars(data, 'update');
        } catch (error) {
          if (version !== generation) return;
          const hasBars = chart.getDataList().length > 0;
          const fallback = hasBars ? '分时刷新失败，当前展示最近一次成功数据' : '获取分时数据失败';
          onError(getMarketKlineErrorMessage(error, fallback), hasBars ? 'stale' : 'error');
        } finally {
          pending = false;
        }
      };
      timer = setInterval(() => void refresh(), MARKET_TIMELINE_REFRESH_MS);
    },
    unsubscribeBar: stop,
  };
  return { loader, stop };
}
