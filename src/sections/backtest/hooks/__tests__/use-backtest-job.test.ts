/** @vitest-environment jsdom */

import { act, waitFor, renderHook } from '@testing-library/react';

import { getSocket } from 'src/lib/socket';

import { useBacktestJob } from '../use-backtest-job';
import { useBacktestRunWs } from '../use-backtest-run-ws';

const socket = vi.hoisted(() => ({
  connected: true,
  connect: vi.fn(),
  emit: vi.fn(),
  on: vi.fn(),
  off: vi.fn(),
}));

vi.mock('src/lib/socket', () => ({ getSocket: vi.fn(() => socket) }));

describe('useBacktestJob', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('无 jobId 不连接；有 jobId 订阅三类事件并在卸载时完整清理', () => {
    const onReconnect = vi.fn();
    const onProgress = vi.fn();
    const onCompleted = vi.fn();
    const onFailed = vi.fn();
    const { rerender, unmount } = renderHook(
      ({ jobId }) => useBacktestJob(jobId, { onReconnect, onProgress, onCompleted, onFailed }),
      { initialProps: { jobId: null as string | null } }
    );

    expect(getSocket).not.toHaveBeenCalled();
    rerender({ jobId: 'job-1' });

    expect(socket.connect).toHaveBeenCalledTimes(1);
    expect(socket.emit).toHaveBeenCalledWith('subscribe_backtest', { jobId: 'job-1' });
    expect(socket.on.mock.calls.map(([event]) => event)).toEqual([
      'backtest_progress',
      'backtest_completed',
      'backtest_failed',
      'connect',
    ]);

    const handlers = Object.fromEntries(socket.on.mock.calls);
    act(() => {
      handlers.connect();
      handlers.backtest_progress({ jobId: 'another', progress: 1 });
      handlers.backtest_progress({ jobId: 'job-1', progress: 42, step: '撮合' });
      handlers.backtest_completed({ jobId: 'job-1', runId: 'run-1' });
      handlers.backtest_failed({ jobId: 'job-1', reason: '数据不足' });
    });
    expect(onReconnect).toHaveBeenCalledOnce();
    expect(socket.emit).toHaveBeenCalledTimes(2);
    expect(onProgress).toHaveBeenCalledOnce();
    expect(onProgress).toHaveBeenCalledWith({ jobId: 'job-1', progress: 42, step: '撮合' });
    expect(onCompleted).toHaveBeenCalledWith({ jobId: 'job-1', runId: 'run-1' });
    expect(onFailed).toHaveBeenCalledWith({ jobId: 'job-1', reason: '数据不足' });

    unmount();
    expect(socket.emit).toHaveBeenLastCalledWith('unsubscribe_backtest', { jobId: 'job-1' });
    expect(socket.off).toHaveBeenCalledTimes(4);
  });

  it('处理网关的 state 状态和嵌套完成结果', () => {
    const onProgress = vi.fn();
    const onCompleted = vi.fn();
    renderHook(() => useBacktestJob('job-1', { onProgress, onCompleted }));
    const handlers = Object.fromEntries(socket.on.mock.calls);
    const result = { runId: 'r-1', completedAt: '2026-12-11T09:00:00Z' };
    act(() => {
      handlers.backtest_progress({ jobId: 'job-1', progress: 40, state: '交易模拟' });
      handlers.backtest_completed({ jobId: 'job-1', result });
    });
    expect(onProgress).toHaveBeenCalledWith({ jobId: 'job-1', progress: 40, step: '交易模拟' });
    expect(onCompleted).toHaveBeenCalledWith({ jobId: 'job-1', ...result });
  });

  it('列表重连后恢复运行中房间、补取快照并忽略其他房间事件', async () => {
    const onPatch = vi.fn();
    const onRefresh = vi.fn();
    const item = {
      runId: 'r-1',
      jobId: 'job-1',
      name: null,
      strategyType: 'MA_CROSS_SINGLE',
      status: 'RUNNING',
      startDate: '20260101',
      endDate: '20260812',
      benchmarkTsCode: '000300.SH',
      totalReturn: null,
      annualizedReturn: null,
      maxDrawdown: null,
      sharpeRatio: null,
      progress: 40,
      createdAt: '2026-12-11T00:00:00Z',
      completedAt: null,
    };
    const { unmount } = renderHook(() =>
      useBacktestRunWs({
        items: [item, { ...item, jobId: 'finished', runId: 'other', status: 'COMPLETED' }],
        onPatch,
        onRefresh,
      })
    );
    await waitFor(() => expect(socket.emit).toHaveBeenCalledOnce());
    const handlers = Object.fromEntries(socket.on.mock.calls);
    act(() => handlers.connect());
    expect(socket.emit).toHaveBeenCalledTimes(2);
    expect(socket.emit).toHaveBeenLastCalledWith('subscribe_backtest', { jobId: 'job-1' });
    expect(onRefresh).toHaveBeenCalledOnce();
    act(() => handlers.backtest_completed({ jobId: 'elsewhere', runId: 'r-1' }));
    expect(onPatch).not.toHaveBeenCalled();
    const result = { runId: 'r-1', completedAt: '2026-12-11T09:00:00Z' };
    act(() => handlers.backtest_completed({ jobId: 'job-1', result }));
    expect(onPatch).toHaveBeenCalledWith('r-1', {
      status: 'COMPLETED',
      progress: 100,
      completedAt: result.completedAt,
    });
    unmount();
    expect(socket.emit).toHaveBeenLastCalledWith('unsubscribe_backtest', { jobId: 'job-1' });
    expect(socket.off).toHaveBeenCalledTimes(4);
  });

  it('事件处理器读取最新 callback，不因首次 render 闭包过期', () => {
    const first = vi.fn();
    const latest = vi.fn();
    const { rerender } = renderHook(({ onProgress }) => useBacktestJob('job-1', { onProgress }), {
      initialProps: { onProgress: first },
    });
    const progressHandler = socket.on.mock.calls.find(
      ([event]) => event === 'backtest_progress'
    )?.[1];

    rerender({ onProgress: latest });
    act(() => progressHandler({ jobId: 'job-1', progress: 80, step: '统计' }));

    expect(first).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledTimes(1);
    expect(socket.connect).toHaveBeenCalledTimes(1);
  });
});
