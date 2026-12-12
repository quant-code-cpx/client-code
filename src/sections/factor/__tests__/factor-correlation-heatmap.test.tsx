import { useState } from 'react';
import { screen, waitFor } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';

import { FactorCorrelationHeatmap } from '../factor-correlation-heatmap';

const apex = vi.hoisted(() => vi.fn());
vi.mock('apexcharts', () => ({
  default: apex.mockImplementation(() => ({ render: vi.fn(), destroy: vi.fn() })),
}));

it('系数相同、样本变化时更新原矩阵的悬浮提示与下钻', async () => {
  const initial = vi.fn();
  const updated = vi.fn();
  function Matrix() {
    const [sample, setSample] = useState(40);
    return (
      <>
        <button type="button" onClick={() => setSample(80)}>
          重新计算
        </button>
        <FactorCorrelationHeatmap
          onCellClick={sample === 40 ? initial : updated}
          result={{
            tradeDate: '20260812',
            method: 'pearson',
            factors: ['pb', 'roe'],
            factorLabels: ['市净率', '净资产收益率'],
            matrix: [
              [1, 0.31],
              [0.31, 1],
            ],
            nMatrix: [
              [90, sample],
              [sample, 90],
            ],
          }}
        />
      </>
    );
  }
  const { user } = renderWithProviders(<Matrix />);
  await waitFor(() => expect(apex).toHaveBeenCalledTimes(1));
  const config = apex.mock.calls[0][1];
  const cell = { seriesIndex: 0, dataPointIndex: 1 };
  expect(config.tooltip.custom(cell)).toContain('n=40');
  await user.click(screen.getByRole('button', { name: '重新计算' }));
  expect(config.tooltip.custom(cell)).toContain('n=80');
  config.chart.events.dataPointSelection(null, null, cell);
  expect(initial).not.toHaveBeenCalled();
  expect(updated).toHaveBeenCalledWith(0, 1);
  expect(apex).toHaveBeenCalledTimes(1);
});
