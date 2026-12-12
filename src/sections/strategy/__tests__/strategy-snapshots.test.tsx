import { screen } from '@testing-library/react';

import { listRuns } from 'src/api/backtest';
import { getStrategyPerformance } from 'src/api/strategy';
import { renderWithProviders } from 'src/test/test-utils';
import { strategyDetailMock } from 'src/mocks/data/detail-mocks';

import { StrategyRunHistoryCard } from '../strategy-run-history-card';
import { StrategyPerformanceCard } from '../components/strategy-performance-card';

vi.mock('src/api/backtest', () => ({ listRuns: vi.fn() }));
vi.mock('src/api/strategy', () => ({ getStrategyPerformance: vi.fn() }));

const strategy = { ...strategyDetailMock, id: 'target' };
const snapshot = {
  totalReturn: null,
  annualizedReturn: null,
  sharpeRatio: null,
  maxDrawdown: null,
  navSeries: [],
  baseline: null,
};

it('按策略查询失败时不展示同类型的其他回测，重试仍锁定原策略', async () => {
  vi.mocked(listRuns)
    .mockRejectedValueOnce(new Error('历史读取失败'))
    .mockResolvedValueOnce({ items: [], page: 1, pageSize: 5, total: 0 });
  const { user } = renderWithProviders(<StrategyRunHistoryCard strategy={strategy} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('历史读取失败');
  expect(listRuns).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole('button', { name: '重试' }));
  expect(await screen.findByText('暂无回测记录')).toBeVisible();
  expect(vi.mocked(listRuns).mock.calls.map((call) => call[0]?.strategyId)).toEqual([
    'target',
    'target',
  ]);
});

it('无已完成任务时仅展示业绩空态', async () => {
  vi.mocked(getStrategyPerformance).mockResolvedValueOnce(snapshot);
  renderWithProviders(<StrategyPerformanceCard strategy={strategy} />);
  expect(await screen.findByText(/暂无回测数据/)).toBeVisible();
  expect(screen.queryByText('累计收益')).not.toBeInTheDocument();
});

it('失败可重试，零收益不视为空业绩', async () => {
  vi.mocked(getStrategyPerformance)
    .mockRejectedValueOnce(new Error('业绩读取失败'))
    .mockResolvedValueOnce({ ...snapshot, totalReturn: 0 });
  const { user } = renderWithProviders(<StrategyPerformanceCard strategy={strategy} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('业绩读取失败');
  await user.click(screen.getByRole('button', { name: '重试' }));
  expect(await screen.findByText('累计收益')).toBeVisible();
  expect(screen.queryByText(/暂无回测数据/)).not.toBeInTheDocument();
});
