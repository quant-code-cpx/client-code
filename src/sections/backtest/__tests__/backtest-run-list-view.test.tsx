/** @vitest-environment jsdom */

import type { ReactNode } from 'react';
import type { BacktestRunListItem } from 'src/api/backtest';

import { act, screen, waitFor } from '@testing-library/react';

import { deferred } from 'src/test/deferred';
import { renderWithProviders } from 'src/test/test-utils';
import { listRuns, cancelRun, getRunDetail } from 'src/api/backtest';

import { BacktestRunListView } from '../view/backtest-run-list-view';

const routerPush = vi.hoisted(() => vi.fn());

vi.mock('src/api/backtest', () => ({
  listRuns: vi.fn(),
  cancelRun: vi.fn(),
  getRunDetail: vi.fn(),
}));
vi.mock('src/routes/hooks', () => ({ useRouter: () => ({ push: routerPush }) }));
vi.mock('src/layouts/dashboard', () => ({
  DashboardContent: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock('src/components/iconify', () => ({ Iconify: () => null }));
vi.mock('src/components/date-picker', () => ({ DatePicker: () => null }));
vi.mock('src/sections/backtest/hooks/use-backtest-run-ws', () => ({
  useBacktestRunWs: () => undefined,
}));
vi.mock('src/sections/backtest/backtest-run-list-kpi-bar', () => ({
  BacktestRunListKpiBar: ({ loading, total }: { loading: boolean; total: number }) => (
    <div>{loading ? 'KPI 加载中' : `KPI 总数 ${total}`}</div>
  ),
}));
vi.mock('src/sections/backtest/backtest-run-list-table', () => ({
  BacktestRunListTable: ({
    items,
    loading,
    onCopy,
    onCancel,
    onToggleSelect,
    onToggleSelectAll,
    onPageChange,
  }: {
    items: BacktestRunListItem[];
    loading: boolean;
    onCopy: (item: BacktestRunListItem) => void;
    onCancel: (item: BacktestRunListItem) => void;
    onToggleSelect: (id: string) => void;
    onToggleSelectAll: (ids: string[], checked: boolean) => void;
    onPageChange: (page: number) => void;
  }) => (
    <div>
      {loading ? <span>列表加载中</span> : null}
      {!loading && items.length === 0 ? <span>暂无回测任务</span> : null}
      <button type="button" onClick={() => onPageChange(1)}>
        下一页
      </button>
      <button
        type="button"
        onClick={() =>
          onToggleSelectAll(
            items.map((item) => item.runId),
            true
          )
        }
      >
        选择整页
      </button>
      {items.map((item) => (
        <div key={item.runId}>
          <span>
            {item.name} {item.status}
          </span>
          <button type="button" onClick={() => onToggleSelect(item.runId)}>
            选择 {item.name}
          </button>
          <button type="button" onClick={() => onCopy(item)}>
            复制 {item.name}
          </button>
          <button type="button" onClick={() => onCancel(item)}>
            取消 {item.name}
          </button>
        </div>
      ))}
    </div>
  ),
}));

describe('BacktestRunListView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('首屏展示 loading，完成后透传准确 POST Body 与列表结果', async () => {
    const pending = deferred<ReturnType<typeof runListResponse>>();
    vi.mocked(listRuns).mockReturnValue(pending.promise);

    renderWithProviders(<BacktestRunListView />);

    expect(screen.getByText('列表加载中')).toBeInTheDocument();
    expect(listRuns).toHaveBeenCalledWith(
      { page: 1, pageSize: 20, archived: false },
      expect.any(AbortSignal)
    );

    pending.resolve(runListResponse());

    expect(await screen.findByText('测试回测 RUNNING')).toBeInTheDocument();
    expect(screen.getByText('KPI 总数 1')).toBeInTheDocument();
  });

  it('请求失败支持局部重试并清除错误', async () => {
    vi.mocked(listRuns)
      .mockRejectedValueOnce(new Error('列表服务不可用'))
      .mockResolvedValueOnce(runListResponse([]));

    const { user } = renderWithProviders(<BacktestRunListView />);

    expect(await screen.findByRole('alert')).toHaveTextContent('列表服务不可用');
    await user.click(screen.getByRole('button', { name: '重试' }));

    expect(await screen.findByText('暂无回测任务')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(listRuns).toHaveBeenCalledTimes(2);
  });

  it('取消请求已受理不等于已取消', async () => {
    const item = runItem();
    vi.mocked(listRuns).mockResolvedValue(runListResponse());
    vi.mocked(cancelRun).mockResolvedValue({ runId: item.runId, status: 'CANCEL_REQUESTED' });
    const { user } = renderWithProviders(<BacktestRunListView />);
    await user.click(await screen.findByRole('button', { name: '取消 测试回测' }));
    expect(await screen.findByText('已提交取消请求，请等待任务停止')).toBeInTheDocument();
    expect(screen.queryByText('任务已取消')).toBeNull();
  });

  it('取消完成后只刷新当前页，旧页请求的失败不能覆盖新结果', async () => {
    const cancel = deferred<Awaited<ReturnType<typeof cancelRun>>>();
    const slow = deferred<ReturnType<typeof runListResponse>>();
    vi.mocked(cancelRun).mockReturnValueOnce(cancel.promise);
    vi.mocked(listRuns)
      .mockResolvedValueOnce({ ...runListResponse(), total: 21 })
      .mockReturnValueOnce(slow.promise)
      .mockResolvedValueOnce({
        ...runListResponse([{ ...runItem(), runId: 'r2', name: '第二页任务' }]),
        total: 21,
        page: 2,
      });
    const { user } = renderWithProviders(<BacktestRunListView />);
    await user.click(await screen.findByRole('button', { name: '取消 测试回测' }));
    await user.click(screen.getByRole('button', { name: '下一页' }));
    await act(async () => cancel.resolve({ runId: 'run-1', status: 'CANCELLED' }));
    expect(await screen.findByText('第二页任务 RUNNING')).toBeVisible();
    expect(vi.mocked(listRuns).mock.calls.map(([q]) => q.page)).toEqual([1, 2, 2]);
    expect(vi.mocked(listRuns).mock.calls[1][1]?.aborted).toBe(true);
    await act(async () => slow.reject(new Error('旧请求失败')));
    expect(screen.queryByText('旧请求失败')).toBeNull();
    expect(screen.getByText('第二页任务 RUNNING')).toBeVisible();
  });

  it('跨页全选超过十条时提供提示，取消一项后只传十条真实 ID', async () => {
    const rows = Array.from({ length: 11 }, (_, i) => ({
      ...runItem(),
      runId: 'id-' + i,
      name: '任务' + i,
    }));
    vi.mocked(listRuns).mockImplementation(async ({ page }) => ({
      page: page ?? 1,
      pageSize: 10,
      total: 11,
      items: page === 2 ? rows.slice(10) : rows.slice(0, 10),
    }));
    const { user } = renderWithProviders(<BacktestRunListView />, {
      initialEntries: ['/backtest/runs?pageSize=10'],
    });
    await screen.findByText('任务0 RUNNING');
    await user.click(screen.getByRole('button', { name: '选择整页' }));
    expect(screen.getByRole('button', { name: '加入对比' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: '下一页' }));
    await screen.findByText('任务10 RUNNING');
    await user.click(screen.getByRole('button', { name: '选择整页' }));
    expect(screen.getByRole('button', { name: '加入对比' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: '选择 任务10' }));
    await user.click(screen.getByRole('button', { name: '加入对比' }));
    expect(routerPush).toHaveBeenCalledWith('/backtest/comparison/create', {
      state: { sourceRunIds: rows.slice(0, 10).map((row) => row.runId) },
    });
  });

  it('分词输入时空格保留，关键词和已选排序、页长共同提交', async () => {
    vi.mocked(listRuns).mockResolvedValue(runListResponse());
    const { user } = renderWithProviders(<BacktestRunListView />, {
      initialEntries: ['/backtest/runs?pageSize=10&sort=totalReturn'],
    });
    const field = screen.getByRole('textbox', { name: '关键词搜索' });
    await user.type(field, 'Alpha ');
    await waitFor(() =>
      expect(listRuns).toHaveBeenLastCalledWith(
        expect.objectContaining({ keyword: 'Alpha' }),
        expect.any(AbortSignal)
      )
    );
    expect(field).toHaveValue('Alpha ');
    await user.type(field, '策略');
    await waitFor(() =>
      expect(listRuns).toHaveBeenLastCalledWith(
        expect.objectContaining({
          keyword: 'Alpha 策略',
          page: 1,
          pageSize: 10,
          sort: 'totalReturn',
        }),
        expect.any(AbortSignal)
      )
    );
    await user.clear(field);
    await waitFor(() => expect(vi.mocked(listRuns).mock.lastCall?.[0]?.keyword).toBeUndefined());
  });

  it('复制、取消和批量对比动作保持参数及导航状态', async () => {
    const item = runItem();
    vi.mocked(listRuns).mockResolvedValue(
      runListResponse([item, { ...item, runId: 'run-2', name: '另一任务' }])
    );
    vi.mocked(getRunDetail).mockResolvedValue({
      ...item,
      strategyConfig: { fast: 5, slow: 20 },
      universe: 'HS300',
      initialCapital: 1_000_000,
      rebalanceFrequency: 'MONTHLY',
      priceMode: 'NEXT_OPEN',
    } as never);
    vi.mocked(cancelRun).mockResolvedValue({ runId: item.runId, status: 'CANCELLED' });

    const { user } = renderWithProviders(<BacktestRunListView />);
    await screen.findByText('测试回测 RUNNING');

    await user.click(screen.getByRole('button', { name: '复制 测试回测' }));
    await waitFor(() =>
      expect(routerPush).toHaveBeenCalledWith(
        '/backtest',
        expect.objectContaining({
          state: expect.objectContaining({
            templateId: 'MA_CROSS_SINGLE',
            name: '测试回测（复制）',
            strategyConfig: { fast: 5, slow: 20 },
          }),
        })
      )
    );

    await user.click(screen.getByRole('button', { name: '取消 测试回测' }));
    expect(cancelRun).toHaveBeenCalledWith('run-1');
    expect(await screen.findByText('任务已取消')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '选择 测试回测' }));
    expect(screen.getByRole('button', { name: '加入对比' })).toBeDisabled();
    expect(screen.getByText('请选择 2 至 10 条回测任务')).toBeVisible();
    await user.click(screen.getByRole('button', { name: '选择 另一任务' }));
    await user.click(screen.getByRole('button', { name: '加入对比' }));
    expect(routerPush).toHaveBeenCalledWith('/backtest/comparison/create', {
      state: { sourceRunIds: ['run-1', 'run-2'] },
    });
  });
});

function runListResponse(items = [runItem()]) {
  return { page: 1, pageSize: 20, total: items.length, items };
}

function runItem(): BacktestRunListItem {
  return {
    runId: 'run-1',
    jobId: 'job-1',
    name: '测试回测',
    strategyType: 'MA_CROSS_SINGLE',
    status: 'RUNNING',
    startDate: '20250101',
    endDate: '20251231',
    benchmarkTsCode: '000300.SH',
    totalReturn: null,
    annualizedReturn: null,
    maxDrawdown: null,
    sharpeRatio: null,
    progress: 30,
    createdAt: '2026-08-13T00:00:00.000Z',
    completedAt: null,
  };
}
