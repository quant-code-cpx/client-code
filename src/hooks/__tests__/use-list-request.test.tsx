import { act, waitFor, renderHook } from '@testing-library/react';

import { deferred } from 'src/test/deferred';

import { useListRequest } from '../use-list-request';

describe('useListRequest', () => {
  it.each(['success', 'failure', 'early'])('只处理当前查询，忽略旧请求的 %s', async (order) => {
    const old = deferred<string>();
    const latest = deferred<string>();
    const load = vi.fn((_signal: AbortSignal) => old.promise);
    const next = vi.fn((_signal: AbortSignal) => latest.promise);
    const { result, rerender, unmount } = renderHook(
      (query) => useListRequest(query, { errorMessage: '查询失败' }),
      { initialProps: load }
    );
    const { reload, patchData } = result.current;
    rerender(next);
    expect(load.mock.calls[0][0].aborted).toBe(true);
    if (order === 'early') {
      await act(async () => old.resolve('过期'));
      expect(result.current).toMatchObject({ data: null, loading: true, error: '' });
    }
    await act(async () => latest.resolve('最新'));
    if (order === 'failure') await act(async () => old.reject(new Error('旧错误')));
    if (order === 'success') await act(async () => old.resolve('过期'));
    expect(result.current).toMatchObject({ data: '最新', loading: false, error: '' });
    act(() => patchData((entry) => entry + '状态'));
    expect(result.current.data).toBe('最新状态');
    expect(result.current.reload).toBe(reload);
    expect(result.current.patchData).toBe(patchData);
    act(() => reload());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(next).toHaveBeenCalledTimes(2);
    expect(load).toHaveBeenCalledTimes(1);
    unmount();
    expect(next.mock.calls[1][0].aborted).toBe(true);
  });

  it('同条件重试保留快照，查询变化和停用时隐藏旧内容及错误', async () => {
    const load = vi.fn().mockResolvedValueOnce('快照').mockRejectedValueOnce('失败');
    const other = vi.fn().mockRejectedValue(new Error('新错误'));
    const { result, rerender } = renderHook(
      ({ query, enabled }) => useListRequest(query, { errorMessage: '加载失败', enabled }),
      { initialProps: { query: load, enabled: true } }
    );
    await waitFor(() => expect(result.current.data).toBe('快照'));
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.error).toBe('加载失败'));
    expect(result.current.data).toBe('快照');
    rerender({ query: other, enabled: true });
    expect(result.current).toMatchObject({ data: null, loading: true, error: '' });
    await waitFor(() => expect(result.current.error).toBe('新错误'));
    rerender({ query: other, enabled: false });
    expect(result.current).toMatchObject({ data: null, error: '', loading: false });
    expect(other).toHaveBeenCalledTimes(1);
  });

  it('只在显式配置时跨条件保留历史快照', async () => {
    const first = vi.fn().mockResolvedValue('旧数据');
    const second = vi.fn().mockResolvedValue('新数据');
    const { result, rerender } = renderHook(
      (query) => useListRequest(query, { keepPreviousData: true, errorMessage: '错误' }),
      { initialProps: first }
    );
    await waitFor(() => expect(result.current.data).toBe('旧数据'));
    rerender(second);
    expect(result.current).toMatchObject({ loading: true, data: '旧数据' });
    await waitFor(() => expect(result.current.data).toBe('新数据'));
  });
});
