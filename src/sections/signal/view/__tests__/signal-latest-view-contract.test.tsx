import type { ReactNode } from 'react';
import type { LatestSignalResponse, SignalActivationItem } from 'src/api/signal';

import { screen, within } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';
import { getLatestSignals, listSignalActivations } from 'src/api/signal';

import { SignalLatestView } from '../signal-latest-view';

vi.mock('react-router-dom', () => import('react-router'));
vi.mock('src/api/index-detail', () => ({ fetchIndexDaily: vi.fn().mockResolvedValue([]) }));
vi.mock('src/api/signal', () => ({
  getLatestSignals: vi.fn(),
  listSignalActivations: vi.fn(),
}));
vi.mock('src/layouts/dashboard', () => ({
  DashboardContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('src/components/date-picker', () => ({ DatePicker: () => null }));

const linked: SignalActivationItem = {
  id: 'linked',
  strategyId: 'a',
  strategyName: '策略甲',
  portfolioId: 'portfolio-1',
  isActive: true,
  universe: 'HS300',
  benchmarkTsCode: '000300.SH',
  lookbackDays: 20,
  alertThreshold: 0.5,
  lastSignalDate: '2026-08-12',
  createdAt: '2026-08-10T00:00:00.000Z',
  updatedAt: '2026-08-12T00:00:00.000Z',
};

const latest: LatestSignalResponse = {
  strategyId: 'a',
  strategyName: '策略甲',
  tradeDate: '20260812',
  generatedAt: '2026-08-12T08:30:00.000Z',
  signals: [
    {
      tsCode: '600000.SH',
      stockName: '浦发银行',
      action: 'BUY',
      targetWeight: 0.1,
      confidence: 0.8,
    },
  ],
};

it('按最近信号日排序并用当前策略的激活信息显示组合和基准，不把缺失的数量或持仓权重当 0', async () => {
  vi.mocked(listSignalActivations).mockResolvedValue([
    {
      ...linked,
      id: 'unlinked',
      strategyId: 'b',
      strategyName: '策略乙',
      portfolioId: null,
      benchmarkTsCode: '000905.SH',
      lastSignalDate: null,
    },
    linked,
  ]);
  vi.mocked(getLatestSignals).mockImplementation(async ({ tradeDate }) =>
    tradeDate ? [] : [latest, { ...latest, strategyId: 'b', strategyName: '策略乙' }]
  );
  const { user } = renderWithProviders(<SignalLatestView />);
  expect(await screen.findByText('已关联')).toBeInTheDocument();
  const cards = screen.getAllByRole('button', { name: /查看策略/ });
  expect(cards[0]).toHaveTextContent('策略甲');
  expect(within(cards[0]).getByText('最近信号 2026-08-12')).toBeInTheDocument();
  expect(cards[1]).toHaveTextContent('最近信号 —');
  expect(screen.queryByText(/信号 0 条/)).not.toBeInTheDocument();
  expect(screen.getByText('000300.SH')).toBeInTheDocument();
  expect(screen.getByText('目标权重')).toBeInTheDocument();
  expect(screen.queryByText('现权重')).not.toBeInTheDocument();

  await user.click(cards[1]);
  expect(await screen.findByText('未关联')).toBeInTheDocument();
  expect(screen.getByText('000905.SH')).toBeInTheDocument();
  expect(screen.queryByText('000300.SH')).not.toBeInTheDocument();
});
