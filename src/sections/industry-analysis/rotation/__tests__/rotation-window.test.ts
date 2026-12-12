import { rankMomentum } from '../momentum-ranking';
import { rotationWindow } from '../rotation-window';

describe('行业轮动数据窗口', () => {
  it('空动量不占名次，全部缺失时无排名', () => {
    const missing = { name: '无数据', momentum: null, rank: 1 };
    const negative = { name: '下跌', momentum: -1, rank: 2 };
    expect(rankMomentum([missing, negative])).toEqual([negative]);
    expect(rankMomentum([missing])).toEqual([]);
  });
  it('五个收益区间取六个点，历史抽屉剔除未来行情、估值和成分股', () => {
    const rows = [100, 101, 102, 103, 104, 105, 110].map((close, index) => ({
      tradeDate: '2026080' + (index + 1),
      close,
      pctChange: 1,
      benchmarkReturn: null,
      cumReturn: 0,
    }));
    const result = rotationWindow(
      {
        sectorName: '行业',
        tradeDate: '20260807',
        pctChange: null,
        amount: null,
        netAmount: 123,
        momentum: null,
        pePercentile: 90,
        pbPercentile: 99,
        returnTrend: rows,
        flowTrend: rows.map((row, index) => ({
          tradeDate: row.tradeDate,
          netInflow: 2,
          cumulativeInflow: 2 * (index + 1),
        })),
        topStocks: [{ tsCode: 'A', name: 'A', pctChg: null, peTtm: null, pb: null, totalMv: null }],
      },
      5,
      '20260806'
    );
    expect(result.fullPeriod).toBe(true);
    expect(result.detail.tradeDate).toBe('20260806');
    expect(result.detail.returnTrend).toHaveLength(5);
    expect(result.detail.returnTrend.at(-1)?.cumReturn).toBeCloseTo(5);
    expect(result.detail.flowTrend.at(-1)?.cumulativeInflow).toBe(10);
    expect(result.detail.pePercentile).toBeNull();
    expect(result.detail.topStocks).toEqual([]);
  });
});
