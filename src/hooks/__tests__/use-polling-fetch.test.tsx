import { act, renderHook } from '@testing-library/react';

import { deferred } from 'src/test/deferred';

import { usePollingFetch } from '../use-polling-fetch';

beforeEach(() => {
  vi.useFakeTimers();
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
});

afterEach(() => {
  vi.useRealTimers();
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
});

describe('usePollingFetch', () => {
  it('保持 single-flight，并把多次 visibility 恢复合并为一次后续请求', async () => {
    const first = deferred<void>();
    const fetchFn = vi
      .fn()
      .mockReturnValueOnce(first.promise.then(() => undefined))
      .mockResolvedValue(undefined);

    renderHook(() =>
      usePollingFetch(fetchFn, { interval: 1000, pauseWhenHidden: true, enabled: true })
    );
    expect(fetchFn).toHaveBeenCalledTimes(1);

    act(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);

    await act(async () => {
      first.resolve();
      await first.promise;
    });
    expect(fetchFn).toHaveBeenCalledTimes(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(999);
    });
    expect(fetchFn).toHaveBeenCalledTimes(2);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it('disabled 或卸载后，即使在途请求完成也不再调度', async () => {
    const pending = deferred<void>();
    const fetchFn = vi.fn().mockReturnValueOnce(pending.promise).mockResolvedValue(undefined);
    const { rerender, unmount } = renderHook(
      ({ enabled }) => usePollingFetch(fetchFn, { interval: 1000, enabled }),
      { initialProps: { enabled: true } }
    );
    expect(fetchFn).toHaveBeenCalledTimes(1);

    rerender({ enabled: false });
    await act(async () => {
      pending.resolve();
      await pending.promise;
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);

    rerender({ enabled: true });
    expect(fetchFn).toHaveBeenCalledTimes(2);

    unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });
});

it('手动刷新会合并为一次补读，等待补读完成，关闭自动轮询后仍能手动触发', async () => {
  const first = deferred<void>();
  const second = deferred<void>();
  const loader = vi
    .fn<(signal: AbortSignal) => Promise<void>>()
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise)
    .mockResolvedValue(undefined);
  const { result, rerender } = renderHook(
    (enabled: boolean) => usePollingFetch(loader, { enabled }),
    { initialProps: true }
  );
  const finished = vi.fn();
  const writeRefresh = result.current.refresh().then(finished);
  const manual = result.current.refresh();
  expect(loader).toHaveBeenCalledTimes(1);
  expect(loader.mock.calls[0][0].aborted).toBe(true);
  first.resolve();
  await act(async () => vi.advanceTimersByTimeAsync(0));
  expect(loader).toHaveBeenCalledTimes(2);
  expect(finished).not.toHaveBeenCalled();
  second.resolve();
  await Promise.all([writeRefresh, manual]);
  expect(finished).toHaveBeenCalledOnce();
  rerender(false);
  await result.current.refresh();
  expect(loader).toHaveBeenCalledTimes(3);
  expect(vi.getTimerCount()).toBe(0);
});

it('卸载会撤销读取和排队中的刷新', async () => {
  const pending = deferred<void>();
  const loader = vi.fn<(signal: AbortSignal) => Promise<void>>().mockReturnValue(pending.promise);
  const { result, unmount } = renderHook(() => usePollingFetch(loader));
  const done = result.current.refresh();
  unmount();
  expect(loader.mock.calls[0][0].aborted).toBe(true);
  pending.resolve();
  await done;
  expect(loader).toHaveBeenCalledTimes(1);
});

it('运行状态在异步请求后提交时，下一轮立即采用新的间隔', async () => {
  const load = vi.fn().mockResolvedValue(undefined);
  const { rerender } = renderHook(
    (running: boolean) => usePollingFetch(load, { interval: running ? 5_000 : 30_000 }),
    { initialProps: false }
  );
  await act(async () => vi.advanceTimersByTimeAsync(0));
  rerender(true);
  await act(async () => vi.advanceTimersByTimeAsync(4999));
  expect(load).toHaveBeenCalledOnce();
  await act(async () => vi.advanceTimersByTimeAsync(1));
  expect(load).toHaveBeenCalledTimes(2);
  rerender(false);
  await act(async () => vi.advanceTimersByTimeAsync(29_999));
  expect(load).toHaveBeenCalledTimes(2);
  await act(async () => vi.advanceTimersByTimeAsync(1));
  expect(load).toHaveBeenCalledTimes(3);
});
