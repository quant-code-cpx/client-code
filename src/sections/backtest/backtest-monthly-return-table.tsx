import type { BacktestEquityPoint } from 'src/api/backtest';

import { useMemo } from 'react';

import { MonthlyReturnTable } from 'src/components/monthly-return-table/monthly-return-table';

interface BacktestMonthlyReturnTableProps {
  points: BacktestEquityPoint[];
}

type MonthlyData = Record<string, Record<string, number>>;

export function buildMonthlyReturns(
  points: Pick<BacktestEquityPoint, 'nav' | 'tradeDate'>[]
): MonthlyData {
  const data: MonthlyData = {};
  const sorted = points
    .map(({ tradeDate, nav }) => ({ date: tradeDate.replace(/-/g, ''), nav }))
    .sort((a, b) => a.date.localeCompare(b.date));
  // 包含换月首日。第一段从回测起始净值计，后续各段从前月末净值计。
  let previousClose = sorted[0]?.nav;
  sorted.forEach(({ date, nav }, index) => {
    if (date.slice(0, 6) === sorted[index + 1]?.date.slice(0, 6)) return;
    const year = date.slice(0, 4);
    if (!data[year]) data[year] = {};
    if (previousClose > 0 && Number.isFinite(nav)) {
      data[year][date.slice(4, 6)] = nav / previousClose - 1;
    }
    previousClose = nav;
  });
  return data;
}

export function BacktestMonthlyReturnTable({ points }: BacktestMonthlyReturnTableProps) {
  const data = useMemo(() => buildMonthlyReturns(points), [points]);
  return <MonthlyReturnTable data={data} />;
}
