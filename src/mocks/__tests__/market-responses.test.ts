import { marketResponses } from '../market-responses';

it('资金演示接口按维度和请求条数返回双榜、单榜', () => {
  const stock = marketResponses['/api/market/main-flow-ranking'];
  const sector = marketResponses['/api/market/sector-flow-ranking'];
  expect(stock({ limit: 100, dual: true })).toMatchObject({
    topInflow: expect.objectContaining({ length: 100 }),
    topOutflow: expect.objectContaining({ length: 100 }),
  });
  expect(stock({ limit: 2, trade_date: '20260310' })).toMatchObject({
    tradeDate: '20260310',
    data: expect.objectContaining({ length: 2 }),
  });
  expect(
    sector({ limit: 30, dual: true, content_type: 'CONCEPT', sort_by: 'buy_elg_amount' })
  ).toMatchObject({
    contentType: 'CONCEPT',
    topInflow: expect.objectContaining({ length: 30 }),
    topOutflow: expect.objectContaining({ length: 30 }),
  });
});

it('演示模式北向当日和累计值为空，历史查询遵守截止日，快照含日期与条数', () => {
  const flow = marketResponses['/api/market/hsgt-flow']({ trade_date: '20260320', days: 1 });
  expect(flow).toMatchObject({
    history: [
      { tradeDate: expect.stringContaining('2026-03-20'), northMoney: null, hgt: null, sgt: null },
    ],
  });
  const trend = marketResponses['/api/market/hsgt-trend']({ period: '3m' }) as {
    data: Array<{ northMoney: number | null; cumulativeNorth: number | null }>;
  };
  expect(trend.data.length).toBeGreaterThan(0);
  expect(
    trend.data.every((item) => item.northMoney === null && item.cumulativeNorth === null)
  ).toBe(true);
  expect(
    marketResponses['/api/heatmap/snapshot/trigger']({ trade_date: '20260320' })
  ).toMatchObject({ tradeDate: '20260320', totalRecords: expect.any(Number) });
});
