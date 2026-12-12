import type { KlineBlock } from 'src/types/agent/generated';

import { screen } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';

import { StockKline, normalizeKlineSeries } from '../stock-kline';

const chartCapture = vi.hoisted(() => ({
  options: {} as Record<string, Record<string, unknown>>,
  series: {} as Record<string, Array<{ data: Array<{ y: number | null }> }>>,
}));

vi.mock('src/components/chart/chart', () => ({
  Chart: ({
    type,
    options,
    series,
  }: {
    type: string;
    options: Record<string, unknown>;
    series: Array<{ data: Array<{ y: number | null }> }>;
  }) => {
    chartCapture.options[type] = options;
    chartCapture.series[type] = series;
    return <div data-testid={`chart-${type}`} />;
  },
}));

const block: KlineBlock = {
  blockId: 'kline_test',
  schemaVersion: 1,
  type: 'KLINE',
  tsCode: '600519.SH',
  frequency: 'DAILY',
  adjustment: 'NONE',
  priceUnit: '元',
  volumeUnit: '手',
  amountUnit: '千元',
  bars: [
    { tradeDate: '20260718', open: 10, high: 12, low: 9, close: 11, volume: 2, amount: 22 },
    { tradeDate: '20260717', open: 9, high: 11, low: 8, close: 10, volume: null, amount: 10 },
    { tradeDate: '20260718', open: 10, high: 13, low: 9, close: 12, volume: 3, amount: 36 },
    {
      tradeDate: '20260719',
      open: null,
      high: null,
      low: null,
      close: null,
      volume: null,
      amount: null,
    },
  ],
  provenance: {
    sourceType: 'DATABASE',
    citationIds: [],
    asOf: { tradeDate: '20260719', retrievedAt: '2026-07-20T00:00:00.000Z' },
    timezone: 'Asia/Shanghai',
    currency: 'CNY',
    unit: '元',
    adjustment: 'NONE',
  },
};

describe('StockKline', () => {
  it('没有完整 OHLC 时仍展示有用的原始值，缺失字段使用占位符', () => {
    const series = normalizeKlineSeries({ ...block, bars: [{ ...block.bars[0], open: null }] });
    renderWithProviders(<StockKline series={series} />);
    expect(screen.queryByTestId('chart-candlestick')).not.toBeInTheDocument();
    const table = screen.getByRole('table');
    expect(table.closest('details')).toHaveAttribute('open');
    expect(table).toHaveTextContent('2026-07-18');
    expect(table).toHaveTextContent('—');
    expect(table).toHaveTextContent('11');
  });

  it('空序列不宣称已降级为表格', () => {
    renderWithProviders(<StockKline series={normalizeKlineSeries({ ...block, bars: [] })} />);
    expect(screen.getByRole('alert')).toHaveTextContent('暂无 K 线数据');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it.each([
    ['DAILY', '日线'],
    ['WEEKLY', '周线'],
    ['MONTHLY', '月线'],
  ] as const)('标题和图表名称均包含 %s 对应的周期及复权方式', (frequency, label) => {
    const series = normalizeKlineSeries({ ...block, frequency });
    renderWithProviders(<StockKline series={series} />);
    expect(screen.getByText(new RegExp(label + '.*不复权'))).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAccessibleName(new RegExp(label + '.*不复权'));
  });
  it('按交易日升序、去重，并保留缺失值 warning', () => {
    const series = normalizeKlineSeries(block);

    expect(series.bars.map((bar) => bar.tradeDate)).toEqual(['20260717', '20260718', '20260719']);
    expect(series.bars[1].close).toBe(12);
    expect(series.warnings).toContain('重复交易日已去重');
    expect(series.warnings).toContain('1 条 OHLC 缺失或关系异常，未绘入主图');
  });

  it('提供图表与数据表替代，null 不显示成 0', () => {
    renderWithProviders(<StockKline series={normalizeKlineSeries(block)} />);

    expect(screen.getByRole('img', { name: /600519.SH K 线图/ })).toBeInTheDocument();
    expect(screen.getByTestId('chart-candlestick')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: '600519.SH K 线数据' })).toBeInTheDocument();
    expect(screen.getByText('2026-07-17')).toBeInTheDocument();
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
    expect(screen.getByText(/跨除权除息日比较需谨慎/)).toBeInTheDocument();

    const candleOptions = chartCapture.options.candlestick;
    const xaxis = candleOptions.xaxis as { labels: { formatter: (value: unknown) => string } };
    expect(xaxis.labels.formatter(undefined)).toBe('');

    expect(chartCapture.series.bar[0].data[0].y).toBeNull();
    const volumeOptions = chartCapture.options.bar;
    const tooltip = volumeOptions.tooltip as {
      y: { formatter: (value: number | null) => string };
    };
    expect(tooltip.y.formatter(null)).toBe('—');
  });
});
