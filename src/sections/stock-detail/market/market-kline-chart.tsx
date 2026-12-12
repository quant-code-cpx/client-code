import type { Crosshair, Chart as KLineChartInstance } from 'klinecharts';

import { useRef, useMemo, useState, useEffect } from 'react';

import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';

import { MarketKlinePanel } from './market-kline-panel';
import { createMarketKlineLoader } from './market-kline-loader';
import { createMarketKlineStyles } from './market-kline-styles';
import { mergeMarketBars, timelineAxisTimestamp } from './market-kline-data';
import {
  getMarketKlineWarning,
  MARKET_KLINE_PERIOD_MAP,
  fitLatestMarketViewport,
  MARKET_KLINE_MIN_BAR_SPACE,
  MARKET_KLINE_MAX_BAR_SPACE,
  MARKET_TIMELINE_AVG_INDICATOR,
} from './market-kline-runtime';

import type {
  MarketPeriod,
  MarketKLineData,
  MarketAdjustType,
  MarketDataResult,
  MarketChartStatus,
  MarketSubIndicator,
  MarketMainIndicator,
} from './market-kline.types';

type Props = {
  tsCode: string;
  period: MarketPeriod;
  adjustType: MarketAdjustType;
  mainIndicator: MarketMainIndicator;
  subIndicator: MarketSubIndicator;
  resetToken: number;
  retryToken: number;
  onRetry: () => void;
};

export function MarketKlineChart({
  tsCode,
  period,
  adjustType,
  mainIndicator,
  subIndicator,
  resetToken,
  retryToken,
  onRetry,
}: Props) {
  const theme = useTheme();
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const hostRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<KLineChartInstance | null>(null);
  const mainIndicatorIdRef = useRef<string | null>(null);
  const subIndicatorIdRef = useRef<string | null>(null);
  const appliedConfigRef = useRef<{
    tsCode: string;
    period: MarketPeriod;
    adjustType: MarketAdjustType;
  } | null>(null);
  const [chartVersion, setChartVersion] = useState(0);
  const [status, setStatus] = useState<MarketChartStatus>('loading');
  const [message, setMessage] = useState('');
  const [bars, setBars] = useState<MarketKLineData[]>([]);
  const barsRef = useRef<MarketKLineData[]>([]);
  const [legendBar, setLegendBar] = useState<MarketKLineData | null>(null);
  const styles = useMemo(() => createMarketKlineStyles(theme, period), [period, theme]);
  const stylesRef = useRef(styles);
  const configRef = useRef({ tsCode, period, adjustType });
  stylesRef.current = styles;
  configRef.current = { tsCode, period, adjustType };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    let cancelled = false;
    let chart: KLineChartInstance | null = null;
    let stopLoader: (() => void) | undefined;
    let resizeObserver: ResizeObserver | null = null;
    let animationFrame = 0;
    let viewportAnimationFrame = 0;
    let pendingLegendBar: MarketKLineData | null = null;

    const scheduleViewportFit = (nextPeriod: MarketPeriod, nextBars: MarketKLineData[]) => {
      if (viewportAnimationFrame) window.cancelAnimationFrame(viewportAnimationFrame);
      viewportAnimationFrame = window.requestAnimationFrame(() => {
        viewportAnimationFrame = 0;
        if (!chart || cancelled) return;
        fitLatestMarketViewport(chart, nextPeriod, nextBars, host.clientWidth);
      });
    };

    setStatus('loading');
    setMessage('');
    setBars([]);
    barsRef.current = [];
    setLegendBar(null);

    const applyBars = (data: MarketDataResult, loadType: 'init' | 'forward' | 'update') => {
      if (cancelled) return;
      const { bars: incoming, rejectedCount, duplicateCount } = data;
      const warning = getMarketKlineWarning(rejectedCount, duplicateCount);
      const next = loadType === 'forward' ? mergeMarketBars(barsRef.current, incoming) : incoming;
      barsRef.current = next;
      setBars(next);
      if (loadType === 'init') pendingLegendBar = null;
      if (pendingLegendBar) {
        const timestamp = pendingLegendBar.timestamp;
        pendingLegendBar = next.find((bar) => bar.timestamp === timestamp) ?? null;
      }
      setLegendBar(pendingLegendBar ?? next.at(-1) ?? null);

      if (loadType !== 'forward' || warning) {
        setMessage(warning);
        setStatus(next.length === 0 ? 'empty' : warning ? 'partial' : 'ready');
      }
      if (loadType !== 'forward') scheduleViewportFit(configRef.current.period, next);
    };

    const onCrosshairChange = (value?: unknown) => {
      const crosshair = value as Crosshair | undefined;
      pendingLegendBar = (crosshair?.kLineData as MarketKLineData | undefined) ?? null;
      // v10 鼠标事件可能只携带坐标。
      if (!pendingLegendBar && chart && crosshair?.x != null) {
        const points = chart.convertFromPixel([{ x: crosshair.x }]);
        const index = (Array.isArray(points) ? points[0] : points)?.dataIndex;
        if (index != null) pendingLegendBar = barsRef.current.at(Math.max(0, index)) ?? null;
      }
      if (animationFrame) return;
      animationFrame = window.requestAnimationFrame(() => {
        animationFrame = 0;
        setLegendBar(pendingLegendBar ?? barsRef.current.at(-1) ?? null);
      });
    };
    const clearCrosshair = () => onCrosshairChange();

    const mount = async () => {
      const klinecharts = await import('klinecharts');
      if (cancelled) return;

      if (!klinecharts.getSupportedIndicators().includes(MARKET_TIMELINE_AVG_INDICATOR)) {
        klinecharts.registerIndicator<{ avgPrice: number | null }>({
          name: MARKET_TIMELINE_AVG_INDICATOR,
          shortName: '均价',
          series: 'price',
          figures: [{ key: 'avgPrice', title: '均价: ', type: 'line' }],
          calc: (dataList) =>
            dataList.map((item) => ({
              avgPrice: typeof item.avgPrice === 'number' ? item.avgPrice : null,
            })),
        });
      }

      chart = klinecharts.init(host, {
        locale: 'zh-CN',
        timezone: 'Asia/Shanghai',
        formatter: {
          formatDate: ({ dateTimeFormat, timestamp, template, type }) => {
            const time =
              configRef.current.period === 'T' && type !== 'tooltip' && chart
                ? timelineAxisTimestamp(timestamp, chart.getDataList() as MarketKLineData[])
                : timestamp;
            return time == null ? '' : klinecharts.utils.formatDate(dateTimeFormat, time, template);
          },
        },
        styles: stylesRef.current,
        layout: {
          barSpaceLimit: {
            min: MARKET_KLINE_MIN_BAR_SPACE,
            max: MARKET_KLINE_MAX_BAR_SPACE,
          },
          pane: { minHeight: 96 },
        },
      });

      if (!chart) {
        setMessage('图表初始化失败');
        setStatus('error');
        return;
      }

      const config = configRef.current;
      const { loader, stop } = createMarketKlineLoader({
        chart,
        getConfig: () => configRef.current,
        onBars: applyBars,
        onError: (errorMessage, errorStatus) => {
          setMessage(errorMessage);
          setStatus(errorStatus);
        },
      });
      stopLoader = stop;
      chartRef.current = chart;
      appliedConfigRef.current = config;
      chart.setSymbol({ ticker: config.tsCode, pricePrecision: 2, volumePrecision: 0 });
      chart.setPeriod(MARKET_KLINE_PERIOD_MAP[config.period]);
      chart.setDataLoader(loader);
      chart.setBarSpace(config.period === 'T' ? 3 : 8);
      chart.setOffsetRightDistance(0);
      host.firstElementChild?.setAttribute('tabindex', '0');

      host.addEventListener('mouseleave', clearCrosshair);
      chart.subscribeAction('onCrosshairChange', onCrosshairChange);

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => {
          chart?.resize();
          const activePeriod = configRef.current.period;
          if (activePeriod === 'T') {
            scheduleViewportFit(activePeriod, barsRef.current);
          }
        });
        resizeObserver.observe(host);
      }

      setChartVersion((value) => value + 1);
    };

    void mount();

    return () => {
      cancelled = true;
      stopLoader?.();
      host.removeEventListener('mouseleave', clearCrosshair);
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
      if (viewportAnimationFrame) window.cancelAnimationFrame(viewportAnimationFrame);
      resizeObserver?.disconnect();
      chartRef.current = null;
      mainIndicatorIdRef.current = null;
      subIndicatorIdRef.current = null;
      appliedConfigRef.current = null;
      if (chart)
        void import('klinecharts').then(({ dispose }) => dispose(chart as KLineChartInstance));
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    const previous = appliedConfigRef.current;
    if (!chart || !previous || chartVersion === 0) return;

    const next = { tsCode, period, adjustType };
    const symbolChanged = previous.tsCode !== next.tsCode;
    const periodChanged = previous.period !== next.period;
    const adjustChanged = previous.adjustType !== next.adjustType;
    if (!symbolChanged && !periodChanged && !adjustChanged) return;

    appliedConfigRef.current = next;
    setStatus('loading');
    setMessage('');
    setBars([]);
    barsRef.current = [];
    setLegendBar(null);

    if (symbolChanged) {
      chart.setSymbol({ ticker: next.tsCode, pricePrecision: 2, volumePrecision: 0 });
    }
    if (periodChanged) {
      chart.setPeriod(MARKET_KLINE_PERIOD_MAP[next.period]);
    } else if (!symbolChanged) {
      chart.resetData();
    }
    chart.setBarSpace(next.period === 'T' ? 3 : 8);
    chart.setOffsetRightDistance(0);
  }, [adjustType, chartVersion, period, tsCode]);

  useEffect(() => {
    if (retryToken === 0) return;
    setStatus('loading');
    setMessage('');
    chartRef.current?.resetData();
  }, [retryToken]);

  useEffect(() => {
    chartRef.current?.setStyles(styles);
  }, [styles]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || chartVersion === 0) return;

    if (mainIndicatorIdRef.current) {
      chart.removeIndicator({ id: mainIndicatorIdRef.current });
      mainIndicatorIdRef.current = null;
    }

    if (period === 'T') {
      mainIndicatorIdRef.current = chart.createIndicator({
        name: MARKET_TIMELINE_AVG_INDICATOR,
        paneId: 'candle_pane',
        styles: { lines: [{ color: theme.palette.warning.main, size: 1.25 }] },
      });
    } else if (mainIndicator !== 'NONE') {
      mainIndicatorIdRef.current = chart.createIndicator(
        {
          name: mainIndicator,
          paneId: 'candle_pane',
          ...(mainIndicator === 'MA' ? { calcParams: [5, 10, 20, 60] } : {}),
        },
        true
      );
    }
  }, [chartVersion, mainIndicator, period, theme.palette.warning.main]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || chartVersion === 0) return;

    if (subIndicatorIdRef.current) {
      chart.removeIndicator({ id: subIndicatorIdRef.current });
      subIndicatorIdRef.current = null;
    }

    if (subIndicator !== 'NONE') {
      const paneId = `market_${subIndicator.toLowerCase()}_pane`;
      subIndicatorIdRef.current = chart.createIndicator({ name: subIndicator, paneId }, false);
      chart.setPaneOptions({ id: paneId, height: 128, minHeight: 96 });
    }
  }, [chartVersion, subIndicator]);

  useEffect(() => {
    if (resetToken === 0) return;
    const chart = chartRef.current;
    if (!chart) return;
    if (period === 'T') {
      fitLatestMarketViewport(chart, period, barsRef.current, hostRef.current?.clientWidth ?? 0);
    } else {
      chart.setBarSpace(8);
      chart.scrollToRealTime(reduceMotion ? 0 : 180);
    }
  }, [period, reduceMotion, resetToken]);

  return (
    <MarketKlinePanel
      tsCode={tsCode}
      period={period}
      status={status}
      message={message}
      bars={bars}
      legendBar={legendBar}
      hostRef={hostRef}
      focusColor={theme.palette.primary.main}
      onRetry={onRetry}
    />
  );
}
