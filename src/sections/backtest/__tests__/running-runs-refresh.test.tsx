import { act, waitFor, renderHook } from '@testing-library/react';

import { listRuns } from 'src/api/backtest';
import { deferred } from 'src/test/deferred';

import { useRunningRunsBadge } from '../hooks/use-running-runs-badge';

vi.mock('src/api/backtest', () => ({ listRuns: vi.fn() }));
it('工作台提交打断旧轮询，只补查一次排队和运行中任务', async () => {
  const old = deferred<Awaited<ReturnType<typeof listRuns>>>();
  const empty = { total: 0, items: [], page: 1, pageSize: 5 };
  vi.mocked(listRuns)
    .mockReturnValueOnce(old.promise)
    .mockResolvedValueOnce(empty)
    .mockResolvedValueOnce({ ...empty, total: 1 })
    .mockResolvedValueOnce(empty);
  const { result, rerender } = renderHook((token: number) => useRunningRunsBadge(token), {
    initialProps: 0,
  });
  rerender(1);
  rerender(2);
  expect(listRuns).toHaveBeenCalledTimes(2);
  await act(async () => old.resolve(empty));
  await waitFor(() => expect(result.current.total).toBe(1));
  expect(listRuns).toHaveBeenCalledTimes(4);
  expect(result.current.error).toBe('');
  expect(result.current.loading).toBe(false);
});

it('一项加载失败时中止同组待处理请求，保留错误并允许重试', async () => {
  const empty = { total: 0, items: [], page: 1, pageSize: 5 };
  vi.mocked(listRuns)
    .mockReset()
    .mockRejectedValueOnce(new Error('排队任务加载失败'))
    .mockReturnValueOnce(deferred<Awaited<ReturnType<typeof listRuns>>>().promise)
    .mockResolvedValue(empty);
  const { result } = renderHook(() => useRunningRunsBadge());
  await waitFor(() => expect(result.current.error).toBe('排队任务加载失败'));
  expect(vi.mocked(listRuns).mock.calls[1][1]?.aborted).toBe(true);
  expect(result.current.loading).toBe(false);
  await act(() => result.current.refresh());
  expect(result.current.error).toBe('');
  expect(listRuns).toHaveBeenCalledTimes(4);
});
