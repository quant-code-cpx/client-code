import { apiClient } from '../client';
import { invalidateBacktestLists } from '../backtest-list';
import { listRuns, cancelRun, listWalkForwardRuns, deleteWalkForwardRun } from '../backtest';

const epochs = vi.hoisted(() => ({ session: 0, token: 0 }));
vi.mock('../client', () => ({
  apiClient: { post: vi.fn() },
  tokenStorage: { getEpoch: () => epochs.token, getSessionEpoch: () => epochs.session },
}));
const post = vi.mocked(apiClient.post);
beforeEach(() => {
  invalidateBacktestLists();
  post.mockReset();
});

it('历史回测先在所有页中按收益排序，再分页，空值排末尾', async () => {
  post.mockResolvedValueOnce({
    total: 3,
    items: [
      { runId: 'null', totalReturn: null },
      { runId: 'positive', totalReturn: 0.1 },
    ],
  });
  post.mockResolvedValueOnce({ total: 3, items: [{ runId: 'negative', totalReturn: -0.05 }] });
  const result = await listRuns({
    status: 'COMPLETED',
    page: 1,
    pageSize: 2,
    sort: 'totalReturn',
    order: 'asc',
  });
  expect(post).toHaveBeenLastCalledWith('/api/backtests/runs/list', {
    page: 2,
    pageSize: 100,
    status: 'COMPLETED',
  });
  expect(result.total).toBe(3);
  expect(result.items.map((item) => item.runId)).toEqual(['negative', 'positive']);
});

it('WF 仅提交后端支持的分页参数，关键词、状态、策略类型和排序作用于所有页面', async () => {
  const valid = { status: 'COMPLETED', baseStrategyType: 'FACTOR_RANKING' };
  post.mockResolvedValueOnce({
    total: 4,
    items: [
      { ...valid, wfRunId: 'r1', name: 'Alpha', oosSharpeRatio: 1 },
      { ...valid, wfRunId: 'alpha2', status: 'FAILED' },
    ],
  });
  post.mockResolvedValueOnce({
    total: 4,
    items: [
      { ...valid, wfRunId: 'alpha3', oosSharpeRatio: 2 },
      { ...valid, wfRunId: 'alpha4', baseStrategyType: 'MA_CROSS_SINGLE' },
    ],
  });
  const result = await listWalkForwardRuns({
    q: 'alpha',
    statuses: ['COMPLETED'],
    strategyTypes: ['FACTOR_RANKING'],
    sortBy: 'oosSharpeRatio',
    sortDir: 'desc',
    pageSize: 1,
  });
  expect(post).toHaveBeenLastCalledWith('/api/backtests/walk-forward/runs/list', {
    page: 2,
    pageSize: 100,
  });
  expect(result.total).toBe(2);
  expect(result.items[0].wfRunId).toBe('alpha3');
});

it('翻页期间结果变化时不返回重复数据', async () => {
  post.mockResolvedValue({ total: 2, items: [{ runId: 'same' }] });
  await expect(listRuns({ sort: 'maxDrawdown' })).rejects.toThrow('任务列表已变化');
});

it('一万条同收益回测按 ID 稳定排序，翻页、改页长和编辑返回对象都不重扫或污染结果', async () => {
  for (let offset = 0; offset < 10_000; offset += 100) {
    post.mockResolvedValueOnce({
      total: 10_000,
      items: Array.from({ length: 100 }, (_, index) => ({
        runId: String(9999 - offset - index).padStart(5, '0'),
        totalReturn: 1,
      })),
    });
  }
  const query = { sort: 'totalReturn', order: 'desc', pageSize: 20 } as const;
  const first = await listRuns({ ...query, page: 1 });
  expect(post).toHaveBeenCalledTimes(100);
  const second = await listRuns({ ...query, page: 2 });
  expect([...first.items, ...second.items].map((item) => item.runId)).toEqual(
    Array.from({ length: 40 }, (_, index) => String(index).padStart(5, '0'))
  );
  first.items[0].totalReturn = 0;
  const larger = await listRuns({ ...query, pageSize: 50 });
  expect(larger.items[0].totalReturn).toBe(1);
  expect(larger.items).toHaveLength(50);
  expect(post).toHaveBeenCalledTimes(100);
});

it('WF 同筛选只切片，改条件、删除后重查，默认倒序直取单页', async () => {
  const reply = {
    total: 2,
    items: [
      { wfRunId: 'r2', status: 'RUNNING' },
      { wfRunId: 'r1', status: 'COMPLETED' },
    ],
  };
  post.mockResolvedValue(reply);
  expect((await listWalkForwardRuns({ q: 'r', pageSize: 1 })).items[0].wfRunId).toBe('r1');
  expect((await listWalkForwardRuns({ q: 'r', pageSize: 1, page: 2 })).items[0].wfRunId).toBe('r2');
  expect(post).toHaveBeenCalledTimes(1);
  const query = { statuses: ['RUNNING'] };
  expect((await listWalkForwardRuns(query)).items[0].wfRunId).toBe('r2');
  expect(post).toHaveBeenCalledTimes(2);
  await deleteWalkForwardRun('r1');
  await listWalkForwardRuns(query);
  expect(post).toHaveBeenCalledTimes(4);
  await listWalkForwardRuns({ page: 4, pageSize: 20 });
  expect(post).toHaveBeenLastCalledWith('/api/backtests/walk-forward/runs/list', {
    page: 4,
    pageSize: 20,
  });
});

it('写入、凭证刷新、换账号、过期和更改筛选会失效，默认排序直接按页查询', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(100);
  try {
    post.mockResolvedValue({ total: 1, items: [{ runId: 'r1' }] });
    const query = { sort: 'totalReturn' } as const;
    await listRuns(query);
    await listRuns(query);
    expect(post).toHaveBeenCalledTimes(1);
    await cancelRun('r1');
    await listRuns(query);
    expect(post).toHaveBeenCalledTimes(3);
    epochs.token += 1;
    await listRuns(query);
    epochs.session += 1;
    await listRuns(query);
    expect(post).toHaveBeenCalledTimes(5);
    clock.mockReturnValue(15_100);
    await listRuns(query);
    await listRuns({ ...query, status: 'RUNNING' });
    expect(post).toHaveBeenCalledTimes(7);
    await listRuns({ page: 2, pageSize: 10 });
    expect(post).toHaveBeenLastCalledWith('/api/backtests/runs/list', { page: 2, pageSize: 10 });
  } finally {
    clock.mockRestore();
  }
});

it('中止、切换账号、任务变更、失败和超出上限的在途查询不留下缓存', async () => {
  const query = { sort: 'totalReturn' } as const;
  const reply = { total: 1, items: [{ runId: 'r1' }] };
  post.mockResolvedValue(reply);
  const controller = new AbortController();
  const aborted = listRuns(query, controller.signal);
  controller.abort();
  await expect(aborted).rejects.toMatchObject({ name: 'AbortError' });
  const otherSession = listRuns(query);
  epochs.session += 1;
  await expect(otherSession).rejects.toThrow('登录状态已变化');
  const outdated = listRuns(query);
  invalidateBacktestLists();
  await outdated;
  post.mockRejectedValueOnce(new Error('加载失败'));
  await expect(listRuns(query)).rejects.toThrow('加载失败');
  post.mockResolvedValueOnce({ total: 100_001, items: [] });
  await expect(listRuns(query)).rejects.toThrow('任务数量超出分页范围');
  expect((await listRuns(query)).items[0].runId).toBe('r1');
  expect(post).toHaveBeenCalledTimes(6);
});
