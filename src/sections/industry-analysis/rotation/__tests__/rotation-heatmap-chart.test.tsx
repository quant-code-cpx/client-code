import type { FlowAnalysisResult, RotationHeatmapResult } from 'src/api/market';

import { screen, waitFor } from '@testing-library/react';

import { deferred } from 'src/test/deferred';
import { renderWithProviders } from 'src/test/test-utils';

import { RotationHeatmapChart } from '../rotation-heatmap-chart';

type ChartMockProps = {
  series: Array<{ data: Array<{ x: string; y: number; netInflowYuan: number | null }> }>;
  options: {
    tooltip?: {
      custom?: (input: { seriesIndex: number; dataPointIndex: number; w: unknown }) => string;
    };
  };
};

const apiMock = vi.hoisted(() => ({
  fetchFlowAnalysis: vi.fn(),
  fetchRotationHeatmap: vi.fn(),
}));

const chartMock = vi.hoisted(() =>
  vi.fn((_props: ChartMockProps) => <div data-testid="rotation-heatmap-chart" />)
);

vi.mock('src/api/market', () => ({
  fetchFlowAnalysis: apiMock.fetchFlowAnalysis,
  fetchRotationHeatmap: apiMock.fetchRotationHeatmap,
}));

vi.mock('src/components/chart', () => ({
  Chart: chartMock,
  useChart: (options: unknown) => options,
}));

function latestChartProps(): ChartMockProps {
  const latestCall = chartMock.mock.calls[chartMock.mock.calls.length - 1];
  if (!latestCall) throw new Error('Chart not rendered');
  return latestCall[0];
}

describe('RotationHeatmapChart', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('资金流数据后返回时，tooltip 仍展示真实区间净流入', async () => {
    const heatmapDeferred = deferred<RotationHeatmapResult>();
    const flowDeferred = deferred<FlowAnalysisResult>();

    apiMock.fetchRotationHeatmap.mockReturnValueOnce(heatmapDeferred.promise);
    apiMock.fetchFlowAnalysis.mockReturnValueOnce(flowDeferred.promise);

    renderWithProviders(<RotationHeatmapChart period="1m" />);

    heatmapDeferred.resolve({
      tradeDate: '20260703',
      sectors: [{ name: '半导体设备', pctChange: 40.03 }],
    });

    await screen.findByTestId('rotation-heatmap-chart');
    expect(latestChartProps().series[0].data[0]).toMatchObject({
      y: 40.03,
      netInflowYuan: null,
    });

    flowDeferred.resolve({
      tradeDate: '20260703',
      period: '20',
      topInflowSectors: [],
      topOutflowSectors: [],
      flows: [
        {
          name: '半导体设备',
          inflowRatio: 0,
          outflowAmountYuan: 0,
          netInflowYuan: 3_089_290_144,
          inflowAmountYuan: 3_089_290_144,
        },
      ],
    });

    await waitFor(() => {
      expect(latestChartProps().series[0].data[0].netInflowYuan).toBe(3_089_290_144);
    });

    const tooltipHtml = latestChartProps().options.tooltip?.custom?.({
      seriesIndex: 0,
      dataPointIndex: 0,
      w: null,
    });

    expect(tooltipHtml).toContain('+30.89亿');
  });

  it('净流入切换后保留小额流出，过滤缺失项，提示按原始符号显示', async () => {
    apiMock.fetchRotationHeatmap.mockResolvedValueOnce({
      tradeDate: '20260703',
      sectors: [
        { name: '银行&保险', pctChange: 1 },
        { name: '无资金数据', pctChange: 1 },
      ],
    });
    apiMock.fetchFlowAnalysis.mockResolvedValueOnce({
      flows: [{ name: '银行&保险', netInflowYuan: -300_000 }],
    });
    const { user } = renderWithProviders(<RotationHeatmapChart period="1m" />);
    await screen.findByTestId('rotation-heatmap-chart');
    await user.click(screen.getByRole('button', { name: '净流入' }));
    expect(latestChartProps().series[0].data).toEqual([
      { x: '银行&保险', y: -0.003, netInflowYuan: -300_000 },
    ]);
    const tip = latestChartProps().options.tooltip?.custom?.({
      seriesIndex: 0,
      dataPointIndex: 0,
      w: null,
    });
    expect(tip).toContain('银行&amp;保险');
    expect(tip).toContain('-30.00万');
  });

  it('1Y 请求 250 日，辅助资金失败时保留涨跌热力图并显式提示', async () => {
    apiMock.fetchRotationHeatmap.mockResolvedValueOnce({
      tradeDate: '20260703',
      sectors: [{ name: '银行', pctChange: 2 }],
    });
    apiMock.fetchFlowAnalysis.mockRejectedValueOnce(new Error('flow failed'));

    renderWithProviders(<RotationHeatmapChart period="1y" />);

    await screen.findByTestId('rotation-heatmap-chart');
    expect(await screen.findByText('净流入暂不可用')).toBeInTheDocument();
    expect(apiMock.fetchRotationHeatmap).toHaveBeenCalledWith({
      trade_date: undefined,
      periods: [250],
    });
    expect(apiMock.fetchFlowAnalysis).toHaveBeenCalledWith(expect.objectContaining({ days: 250 }));
  });
});
