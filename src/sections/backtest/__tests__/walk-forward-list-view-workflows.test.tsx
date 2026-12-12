/** @vitest-environment jsdom */

import type { ReactNode } from 'react';
import type { WalkForwardRunSummary } from 'src/api/backtest';

import { vi } from 'vitest';
import { useLocation, useNavigate } from 'react-router';
import { act, screen, within, waitFor } from '@testing-library/react';

import { deferred } from 'src/test/deferred';
import { renderWithProviders } from 'src/test/test-utils';
import { listWalkForwardRuns, deleteWalkForwardRun } from 'src/api/backtest';

import { WalkForwardListView } from '../view/walk-forward-list-view';
import { WalkForwardListSummary } from '../walk-forward-list-summary';

vi.mock('src/api/backtest', () => ({
  listWalkForwardRuns: vi.fn(),
  deleteWalkForwardRun: vi.fn(),
}));
vi.mock('src/components/iconify', () => ({ Iconify: () => null }));
vi.mock('src/components/scrollbar', () => ({
  Scrollbar: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

function LocationProbe() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <button type="button" onClick={() => navigate(-1)}>
        后退
      </button>
      <button type="button" onClick={() => navigate(1)}>
        前进
      </button>
      <output aria-label="当前位置">
        {location.pathname}
        {location.search}
      </output>
    </>
  );
}

const runningRow: WalkForwardRunSummary = {
  wfRunId: 'wf-running-12345678',
  name: '因子 WF',
  baseStrategyType: 'FACTOR_RANKING',
  windowMode: 'ANCHORED',
  status: 'RUNNING',
  fullStartDate: '20260102',
  fullEndDate: '20260630',
  oosSharpeRatio: 1.2345,
  oosAnnualizedReturn: 0.12,
  oosMaxDrawdown: -0.08,
  wfe: 0.72,
  robustnessLevel: 'GREEN',
  progress: 35,
  createdAt: '2026-07-01T08:00:00Z',
  completedAt: null,
};

const completedRow: WalkForwardRunSummary = {
  ...runningRow,
  wfRunId: 'wf-done-87654321',
  name: null,
  baseStrategyType: 'MA_CROSS_SINGLE',
  windowMode: null,
  status: 'COMPLETED',
  oosSharpeRatio: null,
  oosAnnualizedReturn: -0.03,
  oosMaxDrawdown: null,
  wfe: null,
  robustnessLevel: null,
  progress: 100,
  completedAt: '2026-07-02T08:00:00Z',
};

function response(items: WalkForwardRunSummary[] = [runningRow, completedRow]) {
  return {
    page: 2,
    pageSize: 10,
    total: 25,
    items,
    aggregates: {
      total: 25,
      running: 1,
      avgOosSharpe: 1.23,
      lastCompletedAt: '2026-07-02T08:00:00Z',
    },
  };
}

describe('WalkForwardListSummary', () => {
  const failed = {
    ...completedRow,
    status: 'FAILED',
    completedAt: '2026-07-08T12:00:00Z',
    oosSharpeRatio: 9,
  };
  const cancelled = {
    ...completedRow,
    status: 'CANCELLED',
    completedAt: '2026-07-09T12:00:00Z',
    oosSharpeRatio: 8,
  };
  const success = { ...completedRow, completedAt: '2026-07-02T16:00:00.000Z', oosSharpeRatio: 0 };

  it('列表缺少聚合时只统计本页成功任务，完成时间按上海跨日换算并保留零夏普', () => {
    renderWithProviders(
      <WalkForwardListSummary
        loading={false}
        total={25}
        rows={[runningRow, cancelled, failed, success, { ...completedRow, completedAt: 'invalid' }]}
      />
    );
    expect(screen.getByText('任务总数').nextElementSibling).toHaveTextContent('25');
    expect(screen.getByText('当前页正在运行的任务')).toBeVisible();
    expect(screen.getByText('平均 OOS 夏普').nextElementSibling).toHaveTextContent('0.00');
    expect(screen.getByText('最近完成').nextElementSibling).toHaveTextContent('2026-07-03');
    expect(screen.getByText('当前页最近成功完成日期（北京时间）')).toBeVisible();
  });

  it('本页只有失败、取消和运行中任务时，完成时间和平均夏普均为空', () => {
    renderWithProviders(
      <WalkForwardListSummary loading={false} total={3} rows={[runningRow, cancelled, failed]} />
    );
    expect(screen.getByText('最近完成').nextElementSibling).toHaveTextContent('—');
    expect(screen.getByText('平均 OOS 夏普').nextElementSibling).toHaveTextContent('—');
  });

  it('已有聚合的明确空值不替换为本页数据', () => {
    renderWithProviders(
      <WalkForwardListSummary
        loading={false}
        total={25}
        rows={[success]}
        aggregates={{ total: 25, running: 0, lastCompletedAt: null, avgOosSharpe: null }}
      />
    );
    expect(screen.getByText('最近完成').nextElementSibling).toHaveTextContent('—');
    expect(screen.getByText('平均 OOS 夏普').nextElementSibling).toHaveTextContent('—');
  });
});

describe('WalkForwardListView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listWalkForwardRuns).mockResolvedValue(response());
    vi.mocked(deleteWalkForwardRun).mockResolvedValue({ wfRunId: runningRow.wfRunId });
  });

  it('从 URL 解析筛选与分页 Body，表格列语义对齐且紧凑日期已格式化', async () => {
    const timerToken = {} as NodeJS.Timeout;
    const setIntervalSpy = vi.spyOn(window, 'setInterval').mockImplementation(() => timerToken);
    const { user } = renderWithProviders(
      <>
        <WalkForwardListView />
        <LocationProbe />
      </>,
      {
        initialEntries: [
          '/backtest/walk-forward?q=alpha&statuses=RUNNING,FAILED&strategyTypes=FACTOR_RANKING&page=2&pageSize=10&sortBy=oosSharpeRatio&sortDir=asc',
        ],
      }
    );

    expect(await screen.findByText('因子 WF')).toBeInTheDocument();
    expect(listWalkForwardRuns).toHaveBeenNthCalledWith(
      1,
      {
        page: 2,
        pageSize: 10,
        q: 'alpha',
        statuses: ['RUNNING', 'FAILED'],
        strategyTypes: ['FACTOR_RANKING'],
        sortBy: 'oosSharpeRatio',
        sortDir: 'asc',
      },
      expect.any(AbortSignal)
    );
    expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 10000);
    expect(screen.getByText('平均 OOS 夏普').nextElementSibling).toHaveTextContent('1.23');
    expect(screen.getByText('最近完成').nextElementSibling).toHaveTextContent('2026-07-02');

    const row = screen.getByRole('link', { name: '查看 Walk-Forward 任务：因子 WF' });
    const cells = within(row).getAllByRole('cell');
    expect(cells[1]).toHaveTextContent('因子排序');
    expect(cells[2]).toHaveTextContent('2026-01-02 ~ 2026-06-30');
    expect(cells[3]).toHaveTextContent('ANCHORED');
    expect(row).not.toHaveTextContent('20260102');
    expect(within(row).getByText('+12.00%')).toBeInTheDocument();
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);

    await user.click(row);
    expect(screen.getByRole('status', { name: '当前位置' })).toHaveTextContent(
      '/backtest/walk-forward/wf-running-12345678'
    );
    setIntervalSpy.mockRestore();
  });

  it('筛选、排序、重置、分页和新建入口都同步 URL 并重新请求', async () => {
    const { user } = renderWithProviders(
      <>
        <WalkForwardListView />
        <LocationProbe />
      </>,
      { initialEntries: ['/backtest/walk-forward?page=1&pageSize=10'] }
    );
    expect(await screen.findByText('因子 WF')).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: '搜索任务' }), '  beta  ');
    await waitFor(() =>
      expect(listWalkForwardRuns).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 1, pageSize: 10, q: 'beta' }),
        expect.any(AbortSignal)
      )
    );
    await user.click(screen.getByRole('button', { name: '降序' }));
    await waitFor(() =>
      expect(listWalkForwardRuns).toHaveBeenLastCalledWith(
        expect.objectContaining({ sortDir: 'asc' }),
        expect.any(AbortSignal)
      )
    );
    await user.click(screen.getByRole('button', { name: '下一页' }));
    await waitFor(() =>
      expect(listWalkForwardRuns).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 2, pageSize: 10 }),
        expect.any(AbortSignal)
      )
    );
    await user.click(screen.getByRole('button', { name: '重置' }));
    await waitFor(() =>
      expect(screen.getByRole('status', { name: '当前位置' })).toHaveTextContent(
        '?page=1&pageSize=10'
      )
    );
    await user.click(screen.getByRole('button', { name: '新建 WF 任务' }));
    expect(screen.getByRole('status', { name: '当前位置' })).toHaveTextContent(
      '/backtest/walk-forward/create'
    );
  });

  it('旧页删除回执到达时以当前筛选和页码刷新，忽略更早的响应', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const deletion = deferred<Awaited<ReturnType<typeof deleteWalkForwardRun>>>();
    const slow = deferred<ReturnType<typeof response>>();
    vi.mocked(deleteWalkForwardRun).mockReturnValueOnce(deletion.promise);
    vi.mocked(listWalkForwardRuns)
      .mockResolvedValueOnce(response())
      .mockReturnValueOnce(slow.promise)
      .mockResolvedValueOnce(response([{ ...completedRow, name: '第二页最新任务' }]));
    const { user } = renderWithProviders(<WalkForwardListView />, {
      initialEntries: ['/backtest/walk-forward?page=1&pageSize=10&q=Alpha'],
    });
    await user.click(await screen.findByRole('button', { name: '更多操作：因子 WF' }));
    await user.click(screen.getByRole('menuitem', { name: '删除任务' }));
    await user.click(screen.getByRole('button', { name: '下一页' }));
    await act(async () => deletion.resolve({ wfRunId: runningRow.wfRunId }));
    expect(await screen.findByText('第二页最新任务')).toBeVisible();
    expect(vi.mocked(listWalkForwardRuns).mock.calls.map(([query]) => query.page)).toEqual([
      1, 2, 2,
    ]);
    expect(vi.mocked(listWalkForwardRuns).mock.lastCall?.[0]).toMatchObject({
      q: 'Alpha',
      pageSize: 10,
    });
    expect(vi.mocked(listWalkForwardRuns).mock.calls[1][1]?.aborted).toBe(true);
    await act(async () => slow.resolve(response()));
    expect(screen.queryByText('因子 WF')).toBeNull();
    confirm.mockRestore();
  });

  it('删除末页唯一任务后自动回到有效页并同步 URL', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.mocked(listWalkForwardRuns)
      .mockResolvedValueOnce({ ...response([runningRow]), total: 11 })
      .mockResolvedValueOnce({ ...response([]), total: 10 })
      .mockResolvedValueOnce({
        ...response([{ ...completedRow, name: '第一页任务' }]),
        page: 1,
        total: 10,
      });
    const { user } = renderWithProviders(
      <>
        <WalkForwardListView />
        <LocationProbe />
      </>,
      {
        initialEntries: ['/backtest/walk-forward?page=2&pageSize=10'],
      }
    );
    await user.click(await screen.findByRole('button', { name: '更多操作：因子 WF' }));
    await user.click(screen.getByRole('menuitem', { name: '删除任务' }));
    expect(await screen.findByText('第一页任务')).toBeVisible();
    expect(vi.mocked(listWalkForwardRuns).mock.calls.map(([query]) => query.page)).toEqual([
      2, 2, 1,
    ]);
    expect(screen.getByRole('status', { name: '当前位置' })).toHaveTextContent(
      '?page=1&pageSize=10'
    );
    confirm.mockRestore();
  });

  it('前进和后退时放弃未提交输入，并从 URL 同步关键词、页长和排序', async () => {
    const { user } = renderWithProviders(
      <>
        <WalkForwardListView />
        <LocationProbe />
      </>,
      {
        initialEntries: [
          '/backtest/walk-forward?q=Old+Name&pageSize=10&sortBy=oosSharpeRatio',
          '/backtest/walk-forward?q=New+Name&pageSize=50',
        ],
      }
    );
    const field = screen.getByRole('textbox', { name: '搜索任务' });
    await user.type(field, ' 未提交');
    await user.click(screen.getByRole('button', { name: '后退' }));
    await waitFor(() => expect(field).toHaveValue('Old Name'));
    expect(vi.mocked(listWalkForwardRuns).mock.lastCall?.[0]).toMatchObject({
      q: 'Old Name',
      pageSize: 10,
      sortBy: 'oosSharpeRatio',
    });
    await user.click(screen.getByRole('button', { name: '前进' }));
    await waitFor(() => expect(field).toHaveValue('New Name'));
    expect(vi.mocked(listWalkForwardRuns).mock.lastCall?.[0]).toMatchObject({
      q: 'New Name',
      pageSize: 50,
      sortBy: 'createdAt',
    });
  });

  it('忽略非法 URL 的页码、页长和枚举，逐字输入与粘贴多词搜索一致', async () => {
    const { user } = renderWithProviders(
      <>
        <WalkForwardListView />
        <LocationProbe />
      </>,
      {
        initialEntries: [
          '/backtest/walk-forward?page=0.5&pageSize=99&statuses=PARTIAL,BAD,RUNNING&strategyTypes=unknown&sortBy=oops&sortDir=bad',
        ],
      }
    );
    await screen.findByText('因子 WF');
    expect(vi.mocked(listWalkForwardRuns).mock.lastCall?.[0]).toMatchObject({
      page: 1,
      pageSize: 20,
      statuses: ['RUNNING'],
      strategyTypes: [],
      sortBy: 'createdAt',
      sortDir: 'desc',
    });
    const field = screen.getByRole('textbox', { name: '搜索任务' });
    await user.type(field, 'Alpha Beta');
    await waitFor(() =>
      expect(vi.mocked(listWalkForwardRuns).mock.lastCall?.[0]?.q).toBe('Alpha Beta')
    );
    expect(screen.getByRole('status', { name: '当前位置' })).toHaveTextContent('q=Alpha+Beta');
    await user.click(screen.getByRole('button', { name: '重置' }));
    expect(field).toHaveValue('');
    await user.click(field);
    await user.paste('Alpha Beta');
    await waitFor(() =>
      expect(vi.mocked(listWalkForwardRuns).mock.lastCall?.[0]?.q).toBe('Alpha Beta')
    );
    expect(field).toHaveValue('Alpha Beta');
  });

  it('删除要求确认，成功刷新；失败与非 Error 均展示可关闭原因', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    const { user } = renderWithProviders(<WalkForwardListView />);
    expect(await screen.findByText('因子 WF')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '更多操作：因子 WF' }));
    await user.click(screen.getByRole('menuitem', { name: '删除任务' }));
    expect(deleteWalkForwardRun).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: '更多操作：因子 WF' }));
    await user.click(screen.getByRole('menuitem', { name: '删除任务' }));
    await waitFor(() => expect(deleteWalkForwardRun).toHaveBeenCalledWith(runningRow.wfRunId));
    await waitFor(() => expect(listWalkForwardRuns).toHaveBeenCalledTimes(2));

    vi.mocked(deleteWalkForwardRun).mockRejectedValueOnce(new Error('运行中任务不可删除'));
    await user.click(screen.getByRole('button', { name: '更多操作：因子 WF' }));
    await user.click(screen.getByRole('menuitem', { name: '删除任务' }));
    expect(await screen.findByText('运行中任务不可删除')).toBeInTheDocument();
    confirmSpy.mockRestore();
  });

  it('覆盖 loading、empty、Error 与非 Error 列表失败', async () => {
    let resolveRuns: (value: ReturnType<typeof response>) => void = () => undefined;
    vi.mocked(listWalkForwardRuns).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRuns = resolve;
        })
    );
    const first = renderWithProviders(<WalkForwardListView />);
    expect(document.querySelectorAll('.MuiSkeleton-root').length).toBeGreaterThan(10);
    resolveRuns(response([]));
    expect(await screen.findByText('暂无 Walk-Forward 任务')).toBeInTheDocument();
    first.unmount();

    vi.mocked(listWalkForwardRuns).mockRejectedValueOnce(new Error('WF 服务不可用'));
    const second = renderWithProviders(<WalkForwardListView />);
    expect(await screen.findByText('WF 服务不可用')).toBeInTheDocument();
    second.unmount();

    vi.mocked(listWalkForwardRuns).mockRejectedValueOnce('offline');
    renderWithProviders(<WalkForwardListView />);
    expect(await screen.findByText('加载 Walk-Forward 列表失败')).toBeInTheDocument();
  });

  it('存在活跃任务时 10 秒静默轮询，卸载时清理 interval', async () => {
    let tick: (() => void) | undefined;
    const timerToken = {} as NodeJS.Timeout;
    const setIntervalSpy = vi.spyOn(window, 'setInterval').mockImplementation((handler) => {
      tick = handler as () => void;
      return timerToken;
    });
    const clearIntervalSpy = vi.spyOn(window, 'clearInterval').mockImplementation(() => undefined);
    const view = renderWithProviders(<WalkForwardListView />);
    expect(await screen.findByText('因子 WF')).toBeInTheDocument();
    expect(tick).toBeTypeOf('function');

    await act(async () => tick?.());
    await waitFor(() => expect(listWalkForwardRuns).toHaveBeenCalledTimes(2));
    view.unmount();
    expect(clearIntervalSpy).toHaveBeenCalledWith(timerToken);
    setIntervalSpy.mockRestore();
    clearIntervalSpy.mockRestore();
  });
});
