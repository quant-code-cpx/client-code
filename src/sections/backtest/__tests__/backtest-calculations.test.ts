import { buildMonthlyReturns } from '../backtest-monthly-return-table';

describe('月收益', () => {
  it('按前月末净值计算，包含跨年和单个交易日的首日变动', () => {
    const data = buildMonthlyReturns([
      { tradeDate: '2026-01-02', nav: 1.1 },
      { tradeDate: '2025-12-31', nav: 1 },
      { tradeDate: '2026-02-02', nav: 0.99 },
      { tradeDate: '2026-02-03', nav: 0.99 },
    ]);
    expect(data['2026']['01']).toBeCloseTo(0.1);
    expect(data['2026']['02']).toBeCloseTo(-0.1);
  });

  it('前月末为零时不生成无穷大', () => {
    const data = buildMonthlyReturns([
      { tradeDate: '20260131', nav: 0 },
      { tradeDate: '20260201', nav: 1 },
    ]);
    expect(data['2026']?.['02']).toBeUndefined();
  });
});
