import type { RotationDetailResult } from 'src/api/market';

import { fmtTradeDate } from 'src/utils/format-time';

export function rotationWindow(source: RotationDetailResult, days: number, tradeDate?: string) {
  const inRange = (row: { tradeDate: string }) =>
    !tradeDate || fmtTradeDate(row.tradeDate, 'YYYYMMDD') <= tradeDate;
  const points = source.returnTrend.filter(inRange).slice(-(days + 1));
  const base = points[0]?.close;
  const fullPeriod = points.length === days + 1 && base != null && base > 0;
  const returnTrend = points.slice(fullPeriod ? 1 : 0).map((row) => ({
    ...row,
    cumReturn: base != null && base > 0 && row.close != null ? (row.close / base - 1) * 100 : null,
  }));
  const latest = returnTrend.at(-1);
  const flows = source.flowTrend.filter(inRange).slice(-days);
  const first = flows[0];
  const prior = first ? first.cumulativeInflow - first.netInflow : 0;
  const flowTrend = flows.map((row) => ({
    ...row,
    cumulativeInflow: row.cumulativeInflow - prior,
  }));
  const detail: RotationDetailResult = {
    ...source,
    tradeDate: latest?.tradeDate ?? null,
    pctChange: latest?.pctChange ?? null,
    netAmount: flowTrend.at(-1)?.netInflow ?? null,
    returnTrend,
    flowTrend,
    // 估值和成分股没有历史截止日参数。
    ...(tradeDate ? { pePercentile: null, pbPercentile: null, topStocks: [] } : {}),
  };
  return { detail, fullPeriod };
}
