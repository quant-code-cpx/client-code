import type { FactorDef } from 'src/api/factor';

import { parseTradeDate } from 'src/utils/format-time';
import { fRatioPercent } from 'src/utils/format-number';
import { compareNullableNumber } from 'src/utils/compare-nullable-number';

import type { SortKey } from './hooks/use-factor-library-filters';

export { fmtTradeDate as fmtDate } from 'src/utils/format-time';

export const fmtNum = (v: number | null | undefined, digits = 2): string =>
  v == null || !Number.isFinite(v) ? '—' : v.toFixed(digits);

export const fmtPercent = (value: number | null | undefined): string =>
  value == null || !Number.isFinite(value)
    ? '—'
    : fRatioPercent(value, { maximumFractionDigits: 2 });

export function compareFactors(a: FactorDef, b: FactorDef, key: SortKey, order: 'asc' | 'desc') {
  if (key === 'name') return a.name.localeCompare(b.name) * (order === 'asc' ? 1 : -1);
  if (key === 'lastComputeDate') {
    return compareNullableNumber(
      parseTradeDate(a.summary?.lastComputeDate)?.valueOf(),
      parseTradeDate(b.summary?.lastComputeDate)?.valueOf(),
      order
    );
  }
  return compareNullableNumber(a.summary?.[key], b.summary?.[key], order);
}
