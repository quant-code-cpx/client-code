import type { ReactNode } from 'react';
import type { Strategy, ListStrategiesResponse } from 'src/api/strategy';

import { MemoryRouter } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import { act, render, screen, waitFor } from '@testing-library/react';

import { deferred } from 'src/test/deferred';

const { mockListStrategies } = vi.hoisted(() => ({
  mockListStrategies: vi.fn(),
}));

vi.mock('src/api/signal', () => ({
  listSignalActivations: vi.fn(async () => [
    { strategyId: 'active', isActive: true },
    { strategyId: 'active', isActive: true },
    { strategyId: 'inactive', isActive: false },
  ]),
}));

vi.mock('src/api/strategy', () => ({
  cloneStrategy: vi.fn(),
  createStrategy: vi.fn(),
  deleteStrategy: vi.fn(),
  listStrategies: mockListStrategies,
}));

vi.mock('src/routes/hooks', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('src/layouts/dashboard', () => ({
  DashboardContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('src/components/iconify', () => ({ Iconify: () => null }));
vi.mock('src/sections/strategy/components/strategy-summary-bar', () => ({
  StrategySummaryBar: ({ activeStrategyCount }: { activeStrategyCount: number | null }) => (
    <div>激活数 {activeStrategyCount}</div>
  ),
}));
vi.mock('src/sections/strategy/strategy-list-toolbar', () => ({
  StrategyListToolbar: ({
    onFilterChange,
  }: {
    onFilterChange: (patch: { keyword?: string; view?: 'card' | 'table' }) => void;
  }) => (
    <>
      <button type="button" onClick={() => onFilterChange({ keyword: 'beta' })}>
        筛选 beta
      </button>
      <button type="button" onClick={() => onFilterChange({ keyword: 'alpha' })}>
        筛选 alpha
      </button>
      <button type="button" onClick={() => onFilterChange({ view: 'table' })}>
        切换视图
      </button>
    </>
  ),
}));
vi.mock('src/sections/strategy/strategy-card', () => ({
  StrategyCard: ({ strategy }: { strategy: Strategy }) => <div>{strategy.name}</div>,
}));
vi.mock('src/sections/strategy/components/strategy-table', () => ({
  StrategyTable: ({ strategies }: { strategies: Strategy[] }) => (
    <div>{strategies.map((strategy) => strategy.name).join(',')}</div>
  ),
}));
vi.mock('src/sections/strategy/strategy-clone-dialog', () => ({
  StrategyCloneDialog: () => null,
}));
vi.mock('src/sections/strategy/strategy-create-dialog', () => ({
  StrategyCreateDialog: () => null,
}));
vi.mock('src/sections/strategy/strategy-delete-dialog', () => ({
  StrategyDeleteDialog: () => null,
}));

import { StrategyListView } from '../strategy-list-view';

function strategyFixture(id: string, name: string): Strategy {
  return {
    id,
    name,
    userId: 1,
    description: null,
    strategyType: 'multi-factor',
    strategyConfig: {},
    backtestDefaults: null,
    tags: [],
    version: 1,
    isPublic: false,
    createdAt: '2026-08-10T00:00:00.000Z',
    updatedAt: '2026-08-10T00:00:00.000Z',
  };
}

function response(items: Strategy[], total = items.length, page = 1): ListStrategiesResponse {
  return { strategies: items, total, page, pageSize: 12 };
}

describe('StrategyListView request coordination', () => {
  it('按策略去重统计激活记录，先全量筛选收益及夏普，再分页', async () => {
    const run = {
      runId: 'r1',
      completedAt: null,
      status: 'COMPLETED',
      totalReturn: 0.12,
      sharpeRatio: 1.2,
      maxDrawdown: -0.1,
    };
    mockListStrategies.mockResolvedValueOnce(
      response([
        ...Array.from({ length: 12 }, (_, index) =>
          strategyFixture(String(index), `无回测${index}`)
        ),
        { ...strategyFixture('inactive', '未激活'), lastRunSummary: run },
        { ...strategyFixture('active', '已达标'), lastRunSummary: run },
      ])
    );
    render(
      <MemoryRouter initialEntries={['/?minReturn=10&minSharpe=1&activeSignal=1']}>
        <StrategyListView />
      </MemoryRouter>
    );
    expect(await screen.findByText('已达标')).toBeInTheDocument();
    expect(screen.getByText('激活数 1')).toBeInTheDocument();
    expect(screen.queryByText('未激活')).toBeNull();
    expect(mockListStrategies).toHaveBeenCalledWith({ page: 1, pageSize: 100 });
  });
  it('卡片分页无需重复请求，忽略较晚返回的旧筛选结果', async () => {
    mockListStrategies.mockClear();
    const pageTwo = deferred<ListStrategiesResponse>();
    const filtered = deferred<ListStrategiesResponse>();
    mockListStrategies
      .mockResolvedValueOnce(
        response([
          strategyFixture('initial', '初始策略'),
          ...Array.from({ length: 12 }, (_, i) => strategyFixture(String(i), `第${i}号`)),
        ])
      )
      .mockReturnValueOnce(pageTwo.promise)
      .mockReturnValueOnce(filtered.promise);
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <StrategyListView />
      </MemoryRouter>
    );

    await waitFor(() => expect(mockListStrategies).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('初始策略')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Go to page 2' }));
    expect(screen.getByText('第11号')).toBeInTheDocument();
    expect(mockListStrategies).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: '筛选 beta' }));
    await waitFor(() => expect(mockListStrategies).toHaveBeenCalledTimes(2));

    await user.click(screen.getByRole('button', { name: '筛选 alpha' }));
    await waitFor(() => expect(mockListStrategies).toHaveBeenCalledTimes(3));
    expect(mockListStrategies).toHaveBeenLastCalledWith(
      expect.objectContaining({ keyword: 'alpha', page: 1 })
    );

    await act(async () => {
      filtered.resolve(response([strategyFixture('latest', '最新筛选结果')]));
      await filtered.promise;
    });
    expect(await screen.findByText('最新筛选结果')).toBeInTheDocument();

    await act(async () => {
      pageTwo.resolve(response([strategyFixture('stale', '过期第二页')], 25, 2));
      await pageTwo.promise;
    });
    expect(screen.getByText('最新筛选结果')).toBeInTheDocument();
    expect(screen.queryByText('过期第二页')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '切换视图' }));
    await waitFor(() => expect(screen.getByText('最新筛选结果')).toBeInTheDocument());
    expect(mockListStrategies).toHaveBeenCalledTimes(3);
  });
});
