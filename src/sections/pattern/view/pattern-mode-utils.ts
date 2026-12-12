export const dateToYmd = (value: string): string => value.replace(/-/g, '');

export function parseSeriesInput(raw: string): number[] {
  return raw
    .split(/[\s,\n]+/)
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
    .map(Number);
}

export function seriesError(values: number[], extracted = false): string {
  if (values.length < 5)
    return extracted
      ? '该区间交易日不足 5 个，请扩大区间。'
      : '请至少输入 5 个价格点位（当前 ' + values.length + ' 个）。';
  if (values.length > 250) return '价格序列最多允许 250 个点位，当前 ' + values.length + ' 个。';
  const invalid = values.findIndex((v) => !Number.isFinite(v));
  if (invalid >= 0) return '第 ' + (invalid + 1) + ' 个点位不是有效数字。';
  if (!Number.isFinite(Math.max(...values) - Math.min(...values))) return '价格数值超出范围。';
  return '';
}

export function normalizeSeries(values: number[]): number[] {
  if (values.length < 2) return values;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min;
  if (range === 0) return values.map(() => 0.5);
  return values.map((value) => (value - min) / range);
}
