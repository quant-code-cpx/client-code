import type { MainFlowRankingItem, SectorFlowRankingItem } from 'src/api/market';

import dayjs from 'dayjs';

import market from './data/market.json';
import heatmap from './data/heatmap.json';

type Query = Record<string, unknown>;

function rank<T>(rows: T[], value: (row: T) => number | null, body: Query) {
  const size = Number(body.limit ?? 20);
  const ranked = rows
    .filter((row) => value(row) != null)
    .sort((a, b) => Number(value(b)) - Number(value(a)));
  return {
    topInflow: ranked.slice(0, size),
    topOutflow: ranked.reverse().slice(0, size),
  };
}

const defaultDate = dayjs(market.mainFlowRanking.data.tradeDate).format('YYYYMMDD');

function asOf(body: Query) {
  return typeof body.trade_date === 'string' && body.trade_date < defaultDate
    ? body.trade_date
    : defaultDate;
}

// 原留存样本只有前 20 行。补齐独立、具名的演示记录，避免把虚构的资金流出归到真实个股。
function stockRanking(body: Query) {
  const tradeDate = asOf(body);
  const generated = Array.from({ length: 200 }, (_, index): MainFlowRankingItem => {
    const direction = index % 2 === 0 ? 1 : -1;
    const amount = direction * (index + 1) * (100 + Number(tradeDate.slice(-2)));
    return {
      tsCode: 'DEMO' + String(index).padStart(3, '0'),
      name: '演示股票' + (index + 1),
      industry: '演示行业',
      amount: Math.abs(amount) * 100,
      pctChg: (direction * (index + 1)) / 50,
      mainNetInflow: amount,
      elgNetInflow: amount * 0.6,
      lgNetInflow: amount * 0.4,
      mdNetInflow: -amount * 0.7,
      smNetInflow: -amount * 0.3,
    };
  });
  const field =
    body.sort_by === 'pct_chg'
      ? 'pctChg'
      : body.sort_by === 'elg_net_inflow'
        ? 'elgNetInflow'
        : body.sort_by === 'lg_net_inflow'
          ? 'lgNetInflow'
          : 'mainNetInflow';
  const ranks = rank<MainFlowRankingItem>(generated, (row) => row[field], body);
  return body.dual
    ? { tradeDate, ...ranks }
    : { tradeDate, data: body.order === 'asc' ? ranks.topOutflow : ranks.topInflow };
}

function sectorRanking(body: Query) {
  const tradeDate = asOf(body);
  const group =
    body.content_type === 'REGION'
      ? 'region'
      : body.content_type === 'CONCEPT'
        ? 'concept'
        : 'industry';
  const contentType = group.toUpperCase();
  const generated = Array.from({ length: 60 }, (_, index): SectorFlowRankingItem => {
    const direction = index % 2 === 0 ? 1 : -1;
    const net = direction * (index + 1) * (100 + Number(tradeDate.slice(-2))) * 1e5;
    return {
      tsCode: 'DEMO-' + contentType + index,
      name: '演示板块' + (index + 1),
      netAmount: net,
      pctChange: (direction * (index + 1)) / 10,
      close: 100 + index,
      netAmountRate: direction,
      buyElgAmount: net * 0.7,
      buyLgAmount: net * 0.3,
      buyMdAmount: -net * 0.6,
      buySmAmount: -net * 0.4,
    };
  });
  const field =
    body.sort_by === 'pct_change'
      ? 'pctChange'
      : body.sort_by === 'buy_elg_amount'
        ? 'buyElgAmount'
        : 'netAmount';
  const original = tradeDate === defaultDate ? market.sectorFlow.data[group] : [];
  const ranks = rank<SectorFlowRankingItem>([...original, ...generated], (row) => row[field], body);
  return body.dual
    ? { tradeDate, contentType, ...ranks }
    : {
        tradeDate,
        contentType,
        sectors: body.order === 'asc' ? ranks.topOutflow : ranks.topInflow,
      };
}

function hsgtFlow(body: Query) {
  const tradeDate = asOf(body);
  const history = market.hsgtFlow.data.history
    .filter((row) => dayjs(row.tradeDate).format('YYYYMMDD') <= tradeDate)
    .slice(-Number(body.days ?? 20))
    .map((row) => ({ ...row, northMoney: null, hgt: null, sgt: null }));
  return { tradeDate, history };
}

export const marketResponses: Record<string, (body: Query) => unknown> = {
  '/api/market/main-flow-ranking': stockRanking,
  '/api/market/sector-flow-ranking': sectorRanking,
  '/api/market/hsgt-flow': hsgtFlow,
  '/api/market/hsgt-trend': (body) => ({
    period: body.period ?? '3m',
    data: market.hsgtTrend.data.data.map((row) => ({
      ...row,
      northMoney: null,
      hgt: null,
      sgt: null,
      cumulativeNorth: null,
    })),
  }),
  '/api/heatmap/snapshot/trigger': (body) => ({
    tradeDate: body.trade_date ?? defaultDate,
    totalRecords: heatmap.snapshotHistory.data.stockCount,
  }),
};
