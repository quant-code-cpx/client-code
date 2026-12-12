/** @vitest-environment jsdom */

import { screen, waitFor } from '@testing-library/react';
import { it, vi, expect, describe, beforeEach } from 'vitest';

import { fetchIndexTrend } from 'src/api/market';
import { fetchIndexDaily } from 'src/api/index-detail';
import { renderWithProviders } from 'src/test/test-utils';

import { MarketIndexTrendChart } from '../market-index-trend-chart';

vi.mock('src/api/index-detail', () => ({ fetchIndexDaily: vi.fn() }));
vi.mock('src/api/market', () => ({ fetchIndexTrend: vi.fn() }));

vi.mock('src/components/chart', () => ({
  Chart: ({ series }: { series: unknown }) => (
    <div data-testid="series">{JSON.stringify(series)}</div>
  ),
  useChart: () => ({}),
}));

describe('MarketIndexTrendChart', () => {
  beforeEach(() => {
    vi.mocked(fetchIndexTrend).mockResolvedValue({
      tsCode: '000001.SH',
      name: '上证指数',
      period: '3m',
      data: [],
    });
  });

  it('历史日线按选定日期截断，切换指数失败后移除旧走势并允许重试', async () => {
    const row = {
      tradeDate: '20260102',
      close: 3999,
      open: null,
      high: null,
      low: null,
      amount: null,
      vol: null,
      change: null,
      pctChg: null,
      preClose: null,
    };
    vi.mocked(fetchIndexDaily)
      .mockResolvedValueOnce([row, { ...row, tradeDate: '20260103', close: 4000 }])
      .mockRejectedValueOnce(new Error('加载深证失败'))
      .mockResolvedValueOnce([{ ...row, close: 5999 }]);
    const { user } = renderWithProviders(<MarketIndexTrendChart tradeDate="20260102" />);
    expect(await screen.findByTestId('series')).toHaveTextContent('[3999]');
    expect(fetchIndexDaily).toHaveBeenCalledWith({
      ts_code: '000001.SH',
      start_date: '20251002',
      end_date: '20260102',
    });
    await user.click(screen.getByRole('tab', { name: '深证' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('加载深证失败');
    expect(screen.queryByTestId('series')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '重试' }));
    expect(await screen.findByTestId('series')).toHaveTextContent('[5999]');
  });
  it('supports STAR Composite and STAR 50 trend queries', async () => {
    const { user } = renderWithProviders(<MarketIndexTrendChart />);

    await screen.findByText('暂无数据');
    expect(screen.getByRole('tab', { name: '科创综指' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '科创50' })).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: '科创综指' }));
    await waitFor(() => {
      expect(fetchIndexTrend).toHaveBeenLastCalledWith({ ts_code: '000680.SH', period: '3m' });
    });

    await user.click(screen.getByRole('tab', { name: '科创50' }));
    await waitFor(() => {
      expect(fetchIndexTrend).toHaveBeenLastCalledWith({ ts_code: '000688.SH', period: '3m' });
    });
  });
});
