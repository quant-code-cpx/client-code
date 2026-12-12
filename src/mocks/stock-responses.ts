import type { StockListItem, StockListQuery, StockListResult } from 'src/api/stock';

import stock from './data/stock.json';
import { backtestValidationMock } from './data/contract-mocks';

function between(value: number | null, min?: number, max?: number) {
  if (min == null && max == null) return true;
  return value != null && (min == null || value >= min) && (max == null || value <= max);
}

function matches(row: StockListItem, query: StockListQuery) {
  const keyword = query.keyword?.trim().toUpperCase();
  if (
    keyword &&
    ![row.name, row.fullname, row.cnspell, row.tsCode].some((field) =>
      field?.toUpperCase().includes(keyword)
    )
  )
    return false;
  if (query.exchange && row.exchange !== query.exchange) return false;
  if (query.listStatus && row.listStatus !== query.listStatus) return false;
  if (query.isHs && row.isHs !== query.isHs) return false;
  if (query.market && !row.market?.includes(query.market)) return false;
  if (query.industry && !row.industry?.includes(query.industry)) return false;
  if (query.area && !row.area?.includes(query.area)) return false;
  if (query.industries?.length && !query.industries.includes(row.industry ?? '')) return false;
  if (query.areas?.length && !query.areas.includes(row.area ?? '')) return false;
  return (
    between(row.totalMv, query.minTotalMv, query.maxTotalMv) &&
    between(row.peTtm, query.minPeTtm, query.maxPeTtm) &&
    between(row.pb, query.minPb, query.maxPb) &&
    between(row.dvTtm, query.minDvTtm) &&
    between(row.amount, query.minAmount, query.maxAmount) &&
    between(row.turnoverRate, query.minTurnoverRate, query.maxTurnoverRate) &&
    between(row.pctChg, query.minPctChg, query.maxPctChg)
  );
}

// 演示数据只有一个样本集。筛选与总数使用相同样本，不能把真实市场总数用于本地分页。
function list(query: StockListQuery): StockListResult {
  const { page = 1, pageSize = 20, sortBy, sortOrder } = query;
  const rows: StockListItem[] = stock.list.data.items.filter((row) => matches(row, query));
  if (sortBy)
    rows.sort((a, b) => {
      const x = a[sortBy],
        y = b[sortBy];
      if (x === y) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return (x < y ? -1 : 1) * (sortOrder === 'asc' ? 1 : -1);
    });
  return {
    items: rows.slice((page - 1) * pageSize, page * pageSize),
    total: rows.length,
    page,
    pageSize,
  };
}

export const stockResponses: Record<string, (body: Record<string, unknown>) => unknown> = {
  '/api/stock/list': list,
  '/api/stock/search': ({ keyword, limit }) => {
    const term = String(keyword ?? '')
      .trim()
      .toUpperCase();
    if (!term) return [];
    const candidates = new Map(stock.search.data.map((row) => [row.tsCode, row]));
    for (const row of stock.list.data.items) {
      const { tsCode, symbol, name, exchange, market, industry } = row;
      if (name && symbol && !candidates.has(tsCode))
        candidates.set(tsCode, { tsCode, symbol, name, exchange, market, industry });
    }
    return [...candidates.values()]
      .filter(
        (row) =>
          row.tsCode.includes(term) ||
          row.name.includes(term) ||
          stock.list.data.items.some(
            (item) => item.tsCode === row.tsCode && item.cnspell?.toUpperCase().includes(term)
          )
      )
      .slice(0, Number(limit ?? 20));
  },
  '/api/backtests/runs/validate': (body) => {
    if (body.universe !== 'CUSTOM' || !Array.isArray(body.customUniverseTsCodes))
      return backtestValidationMock;
    return {
      ...backtestValidationMock,
      stats: {
        ...backtestValidationMock.stats,
        estimatedUniverseSize: new Set(body.customUniverseTsCodes).size,
      },
    };
  },
};
