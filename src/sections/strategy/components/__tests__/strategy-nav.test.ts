import { buildNavPaths } from '../strategy-performance-card';

it('策略与基准使用共同的日期和纵轴，缺失交易日保留日期间距', () => {
  const { strategyPath, benchmarkPath, baselineChange } = buildNavPaths(
    [
      { date: '2026-08-01', nav: 100 },
      { date: '2026-08-02', nav: 105 },
      { date: '2026-08-03', nav: 110 },
    ],
    [
      { date: '2026-08-01', nav: 1 },
      { date: '2026-08-03', nav: 1.01 },
    ]
  );
  expect(strategyPath).toBe('M4.0,56.0 L140.0,30.0 L276.0,4.0');
  expect(benchmarkPath).toBe('M4.0,56.0 L276.0,50.8');
  expect(baselineChange).toBe('1.00');
});

it('不绘制起始净值为零的基准', () => {
  const result = buildNavPaths(
    [],
    [
      { date: '2026-08-01', nav: 0 },
      { date: '2026-08-02', nav: 1 },
    ]
  );
  expect(result.benchmarkPath).toBe('');
  expect(result.baselineChange).toBeNull();
});
