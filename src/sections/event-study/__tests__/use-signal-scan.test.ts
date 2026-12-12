import type { ScanJobResult, ScanJobReceipt } from 'src/api/event-study';

import { act, renderHook } from '@testing-library/react';

import { getScanJob, scanSignalsAsync } from 'src/api/event-study';

import { scanJobNotice } from '../scan-job-state';
import { useSignalScan } from '../use-signal-scan';

vi.mock('src/api/event-study', () => ({
  getScanJob: vi.fn(),
  scanSignalsAsync: vi.fn(),
}));

const receipt: ScanJobReceipt = { jobId: 'job-1', status: 'QUEUED', tradeDate: '20260812' };
const job: ScanJobResult = {
  ...receipt,
  state: 'waiting',
  progress: 0,
  result: null,
  failedReason: null,
  createdAt: '2026-08-12T08:00:00Z',
  processedAt: null,
  finishedAt: null,
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  vi.mocked(scanSignalsAsync).mockResolvedValue(receipt);
});

afterEach(() => {
  vi.useRealTimers();
});

it('完成未返回数量与明确生成零条分别显示', () => {
  expect(scanJobNotice({ ...job, status: 'COMPLETED', result: null }).message).toBe(
    '未返回生成信号数量'
  );
  expect(
    scanJobNotice({
      ...job,
      status: 'COMPLETED',
      result: {
        signalsGenerated: 0,
        tradeDate: '20260812',
        completedAt: '2026-08-12T08:01:00Z',
      },
    }).message
  ).toBe('共生成信号 0 条');
});

it('排队和延迟等待后查询，未知状态暂停轮询并可停止跟踪', async () => {
  const reload = vi.fn();
  vi.mocked(getScanJob)
    .mockResolvedValueOnce(job)
    .mockResolvedValueOnce({ ...job, status: 'DELAYED', state: 'delayed' })
    .mockResolvedValueOnce({ ...job, status: 'UNKNOWN', state: 'unknown' });
  const { result } = renderHook(() => useSignalScan(reload));
  await act(async () => result.current.start());
  expect(result.current.notice?.title).toBe('扫描任务排队中');
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1500);
  });
  expect(result.current.notice?.title).toBe('扫描任务等待重试');
  await act(async () => {
    await vi.advanceTimersByTimeAsync(9000);
  });
  expect(getScanJob).toHaveBeenCalledTimes(3);
  expect(result.current.queryError).toBeTruthy();
  act(() => result.current.stopTracking());
  expect(result.current.busy).toBe(false);
  expect(reload).not.toHaveBeenCalled();
});

it('提交期间连续点击只提交一次，卸载后提交结果不触发查询', async () => {
  let resolve!: (v: ScanJobReceipt) => void;
  vi.mocked(scanSignalsAsync).mockReturnValueOnce(
    new Promise((done) => {
      resolve = done;
    })
  );
  const reload = vi.fn();
  const { result, unmount } = renderHook(() => useSignalScan(reload));
  act(() => {
    void result.current.start();
    void result.current.start();
  });
  expect(scanSignalsAsync).toHaveBeenCalledTimes(1);
  unmount();
  await act(async () => {
    resolve(receipt);
    await vi.advanceTimersByTimeAsync(5000);
  });
  expect(getScanJob).not.toHaveBeenCalled();
});

it.each(['RUNNING', 'COMPLETED'] as const)(
  '查询结果 %s 在卸载后到达，不恢复轮询或刷新列表',
  async (status) => {
    let resolve!: (v: ScanJobResult) => void;
    vi.mocked(getScanJob).mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      })
    );
    const reload = vi.fn();
    const { result, unmount } = renderHook(() => useSignalScan(reload));
    await act(async () => result.current.start());
    expect(getScanJob).toHaveBeenCalledTimes(1);
    unmount();
    expect(vi.mocked(getScanJob).mock.calls[0][1]?.aborted).toBe(true);
    await act(async () => {
      resolve({ ...job, status });
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(getScanJob).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
  }
);
