import type { ParamSensitivityResult, ParamSensitivityRequest } from 'src/api/backtest';

import type { ParamSearchSpaceItemLocal } from './types';

const MAX_GRID = 100;
function expand(item: ParamSearchSpaceItemLocal): number[] | string {
  const invalid = '每个轴至少需要一个正整数，步长必须为正整数';
  if (item.type === 'enum') {
    const values = item.values ?? [];
    if (
      !values.length ||
      values.some((v) => typeof v !== 'number' || !Number.isSafeInteger(v) || v <= 0)
    )
      return invalid;
    return [...new Set(values.map(Number))];
  }
  const { min, max, step } = item;
  if (
    min == null ||
    max == null ||
    step == null ||
    ![min, max, step].every((v) => Number.isSafeInteger(v) && v > 0)
  )
    return invalid;
  if (max < min) return '最大值不能小于最小值';
  const count = Math.floor((max - min) / step) + 1;
  if (count > MAX_GRID) return '扫描组合不能超过 100 组';
  return Array.from({ length: count }, (_, i) => min + i * step);
}
type Sweep =
  | { error: string; axes?: never }
  | { error: null; axes: Pick<ParamSensitivityRequest, 'paramX' | 'paramY'> };
export function buildSweep(space: Record<string, ParamSearchSpaceItemLocal>): Sweep {
  const keys = Object.keys(space);
  if (keys.length !== 2) return { error: '请选择两个参数进行二维扫描' };
  const [x, y] = keys.map((k) => expand(space[k]));
  if (typeof x === 'string') return { error: x };
  if (typeof y === 'string') return { error: y };
  if (x.length * y.length > MAX_GRID) return { error: '扫描组合不能超过 100 组' };
  const [short, long] = keys[0] === 'shortWindow' ? [x, y] : [y, x];
  if (
    keys.includes('shortWindow') &&
    keys.includes('longWindow') &&
    Math.max(...short) >= Math.min(...long)
  )
    return { error: '短期均线的所有周期必须小于长期均线' };
  return {
    error: null,
    axes: { paramX: { paramKey: keys[0], values: x }, paramY: { paramKey: keys[1], values: y } },
  };
}
export function sweepRows({
  paramX,
  paramY,
  heatmap,
  best,
}: Pick<ParamSensitivityResult, 'paramX' | 'paramY' | 'heatmap' | 'best' | 'metric'>) {
  return paramY.values.flatMap((yVal, yi) =>
    paramX.values.map((xVal, xi) => {
      const value = heatmap[xi]?.[yi] ?? null;
      return {
        xVal,
        yVal,
        value,
        isBest: value !== null && best?.xValue === xVal && best.yValue === yVal,
      };
    })
  );
}
