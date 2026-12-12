import { sweepRows, buildSweep } from '../param-sweep';

const y = { type: 'enum', values: [30, 40] } as const;
describe('参数扫描约束', () => {
  it.each([0, -1, 1e-30, Infinity, NaN])('拒绝非正、非有限或超限步长 %s', (step) => {
    expect(
      buildSweep({
        shortWindow: { type: 'range', min: 3, max: 10, step },
        longWindow: { type: y.type, values: [...y.values] },
      }).error
    ).toBeTruthy();
  });
  it('拒绝超出一百的组合和字符串', () => {
    expect(
      buildSweep({
        shortWindow: { type: 'range', min: 1, max: 11, step: 1 },
        longWindow: { type: 'range', min: 20, max: 29, step: 1 },
      }).error
    ).toMatch(/100/);
    expect(
      buildSweep({
        shortWindow: { type: 'enum', values: ['x'] },
        longWindow: { type: 'enum', values: [30] },
      }).error
    ).toBeTruthy();
  });
  it('回撤按最小值选择，X行Y列，缺失值不参与', () => {
    const rows = sweepRows({
      paramX: { key: 'x', values: [3, 5] },
      paramY: { key: 'y', values: [10, 20, 30] },
      metric: 'maxDrawdown',
      heatmap: [
        [0.14, 0.11, 0.09],
        [0.22, 0.18, null],
      ],
      best: { xValue: 3, yValue: 30, metricValue: 0.09 },
    });
    expect(rows.find((r) => r.isBest)).toEqual({ xVal: 3, yVal: 30, value: 0.09, isBest: true });
    expect(rows.find((r) => r.xVal === 5 && r.yVal === 10)?.value).toBe(0.22);
    expect(rows.filter((r) => r.value === null)).toHaveLength(1);
  });
});
