import type { BuySignal, ScreenerFilters } from 'src/api/screener';

// ----------------------------------------------------------------------
// 默认筛选条件（空 = 无限制）
// ----------------------------------------------------------------------

export const DEFAULT_FILTERS: ScreenerFilters = {};

export const SCREENER_PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

// ----------------------------------------------------------------------
// 交易所选项
// ----------------------------------------------------------------------

export const EXCHANGE_OPTIONS = [
  { value: '', label: '全部' },
  { value: 'SSE', label: '上交所' },
  { value: 'SZSE', label: '深交所' },
  { value: 'BSE', label: '北交所' },
] as const;

// ----------------------------------------------------------------------
// 板块选项
// ----------------------------------------------------------------------

export const MARKET_OPTIONS = [
  { value: '', label: '全部' },
  { value: '主板', label: '主板' },
  { value: '创业板', label: '创业板' },
  { value: '科创板', label: '科创板' },
  { value: '北交所', label: '北交所' },
] as const;

// ----------------------------------------------------------------------
// 排序选项（下拉）
// ----------------------------------------------------------------------

export const SORT_OPTIONS = [
  { value: 'totalMv', label: '总市值' },
  { value: 'peTtm', label: 'PE TTM' },
  { value: 'pb', label: 'PB' },
  { value: 'psTtm', label: 'PS TTM' },
  { value: 'dvTtm', label: '股息率' },
  { value: 'pctChg', label: '涨跌幅' },
  { value: 'close', label: '最新价' },
  { value: 'turnoverRate', label: '换手率' },
  { value: 'roe', label: 'ROE' },
  { value: 'revenueYoy', label: '营收增速' },
  { value: 'netprofitYoy', label: '净利增速' },
  { value: 'mainNetInflow5d', label: '5日主力净流入' },
  { value: 'buySignalCount', label: '偏多信号数' },
  { value: 'grossMargin', label: '毛利率' },
  { value: 'netMargin', label: '净利率' },
  { value: 'debtToAssets', label: '资产负债率' },
] as const;

export const BUY_SIGNAL_LABELS: Record<BuySignal, string> = {
  MACD_GOLDEN_CROSS: 'MACD 金叉',
  KDJ_GOLDEN_CROSS: 'KDJ 金叉',
  MA_BULLISH: '收盘价高于 BOLL 中轨且 DIF 为正',
  BOLL_OVERSOLD: 'BOLL 超卖',
  RSI_OVERSOLD: 'RSI 超卖',
};

// ----------------------------------------------------------------------
// 技术信号选项
// ----------------------------------------------------------------------

export const MACD_SIGNAL_OPTIONS = [
  { value: '', label: '不限' },
  { value: 'golden_cross', label: 'MACD 金叉' },
  { value: 'death_cross', label: 'MACD 死叉' },
] as const;

export const KDJ_SIGNAL_OPTIONS = [
  { value: '', label: '不限' },
  { value: 'golden_cross', label: 'KDJ 金叉' },
  { value: 'death_cross', label: 'KDJ 死叉' },
] as const;

export const RSI_SIGNAL_OPTIONS = [
  { value: '', label: '不限' },
  { value: 'overbought', label: '超买 (RSI6 > 80)' },
  { value: 'oversold', label: '超卖 (RSI6 < 20)' },
] as const;

export const BOLL_SIGNAL_OPTIONS = [
  { value: '', label: '不限' },
  { value: 'above_upper', label: '突破上轨' },
  { value: 'below_lower', label: '跌破下轨' },
  { value: 'squeeze', label: '布林带缩口' },
] as const;

export const MA_TREND_OPTIONS = [
  { value: '', label: '不限' },
  { value: 'bullish', label: '收盘价高于 BOLL 中轨且 DIF 为正' },
  { value: 'bearish', label: '收盘价低于 BOLL 中轨且 DIF 为负' },
] as const;
