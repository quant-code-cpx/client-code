import { act, screen, waitFor, fireEvent } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';

import { MarketHeatmapView } from '../view/market-heatmap-view';

// 保留真实 Chart 和散点组件，替换引擎的绘制层及网络。
const mocks = vi.hoisted(() => ({ apex: vi.fn(), details: vi.fn() }));
vi.mock('apexcharts', () => ({
  default: mocks.apex.mockImplementation(() => ({ render: vi.fn(), destroy: vi.fn() })),
}));
vi.mock('src/api/market', () => ({
  fetchSectorFlow: async () => ({
    industry: [{ tsCode: 'BK0475.DC', name: '银行', pctChange: 1, netAmount: -300_000 }],
  }),
  fetchMainFlowRanking: async () => ({ data: [] }),
}));
vi.mock('src/api/heatmap', () => ({ fetchHeatmapData: mocks.details }));
vi.mock('../heatmap-sector-bar-chart', () => ({ HeatmapSectorBarChart: () => null }));
vi.mock('../heatmap-snapshot-panel', () => ({ HeatmapSnapshotPanel: () => null }));

it('散点净流出保留方向，首次加载明细后原图悬浮提示与点击均使用新缓存', async () => {
  mocks.details.mockResolvedValue([
    { tsCode: '000001.SZ', name: '平安银行', groupName: '银行', industry: '银行', pctChg: 1.2 },
  ]);
  const { user } = renderWithProviders(<MarketHeatmapView embedded tradeDate="20260717" />);
  await waitFor(() => expect(mocks.apex).toHaveBeenCalledTimes(1));
  const config = mocks.apex.mock.calls[0][1];
  expect(config.series[0].data[0][1]).toBe(-0.003);
  const point = { seriesIndex: 0, dataPointIndex: 0 };
  const hover = () => config.tooltip.custom(point);
  expect(hover()).toContain('-30.00万');
  expect(hover()).not.toContain('平安银行');
  fireEvent.click(screen.getByRole('tab', { name: /净流出/ }));
  expect(screen.getByText('-30.00万')).toBeInTheDocument();
  const select = () =>
    act(() => {
      config.chart.events.dataPointSelection(null, null, point);
    });
  select();
  await screen.findByText('平安银行');
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(hover()).toContain('平安银行');
  select();
  expect(mocks.details).toHaveBeenCalledTimes(1);
  expect(mocks.apex).toHaveBeenCalledTimes(1);
});
