/*
 * Locales code
 * https://gist.github.com/raushankrjha/d1c7e35cf87e69aa8b4208a8171a8416
 */

export type InputNumberValue = string | number | null | undefined;

type Options = Intl.NumberFormatOptions;

const DEFAULT_LOCALE = { code: 'zh-CN', currency: 'CNY' };

function processInput(inputValue: InputNumberValue): number | null {
  if (inputValue == null || Number.isNaN(inputValue)) return null;
  return Number(inputValue);
}

// ----------------------------------------------------------------------

export function fNumber(inputValue: InputNumberValue, options?: Options) {
  const locale = DEFAULT_LOCALE;

  const number = processInput(inputValue);
  if (number === null) return '';

  const fm = new Intl.NumberFormat(locale.code, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
    ...options,
  }).format(number);

  return fm;
}

// ----------------------------------------------------------------------

export function fCurrency(inputValue: InputNumberValue, options?: Options) {
  const locale = DEFAULT_LOCALE;

  const number = processInput(inputValue);
  if (number === null) return '';

  const fm = new Intl.NumberFormat(locale.code, {
    style: 'currency',
    currency: locale.currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
    ...options,
  }).format(number);

  return fm;
}

// ----------------------------------------------------------------------

export function fPercent(inputValue: InputNumberValue, options?: Options) {
  const locale = DEFAULT_LOCALE;

  const number = processInput(inputValue);
  if (number === null) return '';

  const fm = new Intl.NumberFormat(locale.code, {
    style: 'percent',
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
    ...options,
  }).format(number / 100);

  return fm;
}

// ----------------------------------------------------------------------

/**
 * 格式化 0–1 比例值为百分比。
 * 例如 0.2341 表示 23.41%，与接收“百分点”的 fPercent 区分。
 */
export function fRatioPercent(inputValue: InputNumberValue, options?: Options) {
  const locale = DEFAULT_LOCALE;

  const number = processInput(inputValue);
  if (number === null) return '';

  return new Intl.NumberFormat(locale.code, {
    style: 'percent',
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
    ...options,
  }).format(number);
}

// ----------------------------------------------------------------------

export function fShortenNumber(inputValue: InputNumberValue, options?: Options) {
  const locale = DEFAULT_LOCALE;

  const number = processInput(inputValue);
  if (number === null) return '';

  const fm = new Intl.NumberFormat(locale.code, {
    notation: 'compact',
    maximumFractionDigits: 2,
    ...options,
  }).format(number);

  return fm.replace(/[A-Z]/g, (match) => match.toLowerCase());
}

// ----------------------------------------------------------------------

/**
 * 将「万元」单位的数值格式化为带中文单位的字符串。
 * 适用于：总市值(totalMv)、流通市值(circMv) 等 Tushare 以万元为单位的字段。
 *
 * @param value  - 原始值（万元），null 返回 '-'
 * @param decimals - 小数位数，默认 2
 */
export function fWanYuan(value: InputNumberValue, decimals = 2): string {
  const num = processInput(value);
  if (num === null) return '-';
  if (Math.abs(num) >= 10000) return `${(num / 10000).toFixed(decimals)}亿`;
  return `${num.toFixed(decimals)}万`;
}

/**
 * 将「千元」单位的数值格式化为带中文单位的字符串。
 * 适用于：成交额(amount) 等 Tushare 以千元为单位的字段。
 *
 * @param value  - 原始值（千元），null 返回 '-'
 * @param decimals - 亿级小数位数，默认 2
 */
export function fQianYuan(value: InputNumberValue, decimals = 2): string {
  const num = processInput(value);
  if (num === null) return '-';
  // 1亿 = 100,000千元
  if (Math.abs(num) >= 100000) return `${(num / 100000).toFixed(decimals)}亿`;
  // 统一只保留「万 / 亿」两个数量级
  return `${(num / 10).toFixed(decimals)}万`;
}

/**
 * 将普通数值格式化为「万 / 亿」单位。
 * 适用于：成交量、股本数量等不带货币含义但需要缩量展示的数字。
 *
 * @param value  - 原始值，null 返回 '-'
 * @param suffix - 单位后缀，如「手」「股」；默认空字符串
 * @param decimals - 小数位数，默认 2
 */
export function fWanYi(value: InputNumberValue, suffix = '', decimals = 2): string {
  const num = processInput(value);
  if (num === null) return '-';
  if (Math.abs(num) >= 100000000) return `${(num / 100000000).toFixed(decimals)}亿${suffix}`;
  return `${(num / 10000).toFixed(decimals)}万${suffix}`;
}

/** 将人民币元换算为亿元；只做单位换算，不负责舍入。 */
export function yuanToYi(value: number): number;
export function yuanToYi(value: number | null | undefined): number | null;
export function yuanToYi(value: number | null | undefined): number | null {
  return value == null || !Number.isFinite(value) ? null : value / 100_000_000;
}

/** 图表序列单位为亿元。小额资金改用万元或元，避免显示为带错误方向的零。 */
function formatFlowYi(yi: number | null | undefined, signed: boolean): string {
  if (yi == null || !Number.isFinite(yi)) return '—';
  const magnitude = Math.abs(yi);
  const [value, unit] =
    magnitude === 0 || magnitude >= 0.01
      ? ([yi, '亿'] as const)
      : magnitude >= 0.0001
        ? ([yi * 10_000, '万'] as const)
        : ([yi * 100_000_000, '元'] as const);
  const rounded = value.toFixed(2);
  return signed ? `${yi > 0 ? '+' : ''}${rounded}${unit}` : `${Number(rounded)}${unit}`;
}

export function fSignedFlowYi(yi: number | null | undefined): string {
  return formatFlowYi(yi, true);
}

export function fFlowAxisYi(yi: number): string {
  return formatFlowYi(yi, false);
}

/**
 * 格式化涨跌幅：自动补 '+'/'-' 前缀，保留指定小数位，结尾加 '%'。
 * null 返回 '-'。
 *
 * @param value    - 涨跌幅数值（百分比，如 1.85 表示 +1.85%）
 * @param decimals - 小数位数，默认 2
 */
export function fPctChg(value: InputNumberValue, decimals = 2): string {
  const num = processInput(value);
  if (num === null) return '-';
  const sign = num > 0 ? '+' : '';
  return `${sign}${num.toFixed(decimals)}%`;
}

/**
 * 格式化带百分号的比率类字段（换手率、股息率等）。
 * null 返回 '-'。
 *
 * @param value    - 原始数值（已是百分比形式，如 0.23 表示 0.23%）
 * @param decimals - 小数位数，默认 2
 */
export function fRatePercent(value: InputNumberValue, decimals = 2): string {
  const num = processInput(value);
  if (num === null) return '-';
  return `${num.toFixed(decimals)}%`;
}
