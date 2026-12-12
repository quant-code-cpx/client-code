import { screen, within, waitFor } from '@testing-library/react';

import { tushareSyncApi } from 'src/api/tushare-sync';
import { render, userEvent, renderWithProviders } from 'src/test/test-utils';

import { SyncLogTab } from '../sync-log-tab';
import { DataGapsPanel } from '../data-gaps-panel';
import { CacheStatsTab } from '../cache-stats-tab';
import { RetryQueueTab } from '../retry-queue-tab';
import { DataQualityTab } from '../data-quality-tab';
import { SyncStatusOverviewPanel } from '../sync-status-overview';

vi.mock('src/components/scrollbar', () => ({
  Scrollbar: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('src/components/date-picker', () => ({
  DatePicker: ({ label }: { label: string }) => <input aria-label={label} />,
}));

vi.mock('src/contexts/sync-notification-context', () => ({
  useLastQualitySummary: () => null,
}));

vi.mock('src/api/tushare-sync', async (importOriginal) => {
  // eslint-disable-next-line @typescript-eslint/consistent-type-imports
  const actual = await importOriginal<typeof import('src/api/tushare-sync')>();
  return {
    ...actual,
    tushareSyncApi: Object.fromEntries(
      Object.keys(actual.tushareSyncApi).map((key) => [key, vi.fn()])
    ),
  };
});

const api = tushareSyncApi as unknown as Record<string, ReturnType<typeof vi.fn>>;

describe('[OPS-B07] local request errors', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });

  it('overview exposes request errors instead of presenting an empty healthy state', async () => {
    api.getOperationsOverview.mockRejectedValue(new Error('overview down'));

    renderWithProviders(<SyncStatusOverviewPanel />);

    expect(await screen.findByText('overview down')).toBeInTheDocument();
    expect(screen.queryByText('核心日频就绪度')).not.toBeInTheDocument();
  });

  it('sync logs expose summary and list errors instead of zero/empty results', async () => {
    api.getSyncLogsSummary.mockRejectedValue(new Error('summary down'));
    api.getSyncLogs.mockRejectedValue(new Error('logs down'));

    renderWithProviders(<SyncLogTab />);

    expect(await screen.findByText('summary down')).toBeInTheDocument();
    expect(await screen.findByText('logs down')).toBeInTheDocument();
    expect(screen.queryByText('暂无同步日志记录')).not.toBeInTheDocument();
  });

  it('quality requests expose block errors without replacing them with empty states', async () => {
    api.getQualityHealth.mockRejectedValue(new Error('health down'));
    api.getQualitySummary.mockRejectedValue(new Error('summary down'));
    api.getQualityReport.mockRejectedValue(new Error('report down'));
    api.getValidationLogs.mockRejectedValue(new Error('validation down'));
    api.getRepairQueueStatus.mockRejectedValue(new Error('repair down'));

    renderWithProviders(<DataQualityTab />);

    expect(await screen.findByText('health down')).toBeInTheDocument();
    expect(await screen.findByText('summary down')).toBeInTheDocument();
  });

  it('天数只刷新质量报告，全局刷新重新请求所有质量分区', async () => {
    const others = [
      api.getQualityHealth,
      api.getQualitySummary,
      api.getValidationLogs,
      api.getRepairQueueStatus,
    ];
    others.forEach((request) => request.mockResolvedValue(null));
    api.getValidationLogs.mockResolvedValue([]);
    api.getQualityReport.mockResolvedValue([]);
    const user = userEvent.setup();
    const { rerender } = render(<DataQualityTab focusPanel="tools" focusRequest={1} />);
    await user.click(await screen.findByRole('button', { name: '14天' }));
    await user.click(screen.getByRole('button', { name: '30天' }));
    expect(api.getQualityReport.mock.calls.map(([days]) => days)).toEqual([7, 14, 30]);
    others.forEach((request) => expect(request).toHaveBeenCalledTimes(1));
    rerender(<DataQualityTab focusPanel="tools" focusRequest={1} refreshKey={1} />);
    await waitFor(() => expect(api.getQualityReport).toHaveBeenCalledTimes(4));
    others.forEach((request) => expect(request).toHaveBeenCalledTimes(2));
    await user.click(screen.getByRole('button', { name: '刷新补数队列状态' }));
    expect(api.getRepairQueueStatus).toHaveBeenCalledTimes(3);
    expect(api.getQualityReport).toHaveBeenCalledTimes(4);
  });

  it('即时对账不覆盖历史，质量检查保留编号并按任务查询状态', async () => {
    api.getQualityHealth.mockResolvedValue(null);
    api.getQualitySummary.mockResolvedValue(null);
    api.getValidationLogs.mockResolvedValue([]);
    api.getRepairQueueStatus.mockResolvedValue(null);
    const row = { dataSet: 'C-01', checkType: 'cross-table', status: 'pass', message: '即时通过' };
    api.getQualityReport.mockResolvedValue([
      { ...row, id: 12, checkDate: '2026-12-10T00:00:00.000Z', message: '上周记录' },
    ]);
    api.runCrossTableCheck.mockResolvedValue([row]);
    api.triggerQualityCheck.mockResolvedValue({ jobId: 'job-7' });
    api.getQualityJob
      .mockRejectedValueOnce(new Error('刷新失败'))
      .mockResolvedValueOnce({ id: 'job-7', status: 'COMPLETED' });
    const { user } = renderWithProviders(<DataQualityTab focusPanel="tools" focusRequest={1} />);
    await user.click(await screen.findByRole('button', { name: '立即执行对账' }));
    const table = await screen.findByRole('table', { name: '即时对账结果' });
    expect(within(table).getByText('即时通过')).toBeInTheDocument();
    expect(within(table).queryByText('检查时间')).not.toBeInTheDocument();
    expect(screen.getByText('上周记录')).toBeInTheDocument();
    expect(screen.getByText(/即时结果 · 近期 · 1 项/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '触发质量检查' }));
    expect(await screen.findByText(/job-7 · 已提交/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '查询任务状态' }));
    expect(await screen.findByText(/刷新失败/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '查询任务状态' }));
    expect(await screen.findByText(/job-7 · 已完成/)).toBeInTheDocument();
    expect(api.getQualityJob).toHaveBeenCalledWith('job-7');
  });

  it('quality focus request expands the data-gap tools panel', async () => {
    api.getQualityHealth.mockResolvedValue({
      status: 'healthy',
      lastCheckAt: null,
      failCount: 0,
      exhaustedRepairs: 0,
    });
    api.getQualitySummary.mockResolvedValue({
      checkedAt: '2026-08-08T00:00:00.000Z',
      totalDataSets: 0,
      counts: { pass: 0, warn: 0, fail: 0 },
      failures: [],
      crossTableCounts: { pass: 0, warn: 0, fail: 0 },
      autoRepairTriggered: false,
      repairTaskCount: 0,
    });
    api.getQualityReport.mockResolvedValue([]);
    api.getValidationLogs.mockResolvedValue([]);
    api.getRepairQueueStatus.mockResolvedValue({
      pending: 0,
      retrying: 0,
      succeeded: 0,
      exhausted: 0,
    });

    renderWithProviders(<DataQualityTab focusPanel="tools" focusRequest={1} />);

    expect(await screen.findByRole('button', { name: '主动检查工具' })).toHaveAttribute(
      'aria-expanded',
      'true'
    );
  });

  it('cache and retry workbenches show request errors', async () => {
    api.getCacheStats.mockRejectedValue(new Error('cache down'));
    const cacheRender = renderWithProviders(<CacheStatsTab />);
    expect(await screen.findByText('cache down')).toBeInTheDocument();
    cacheRender.unmount();

    api.getRetryQueue.mockRejectedValue(new Error('retry down'));
    renderWithProviders(<RetryQueueTab />);
    expect(await screen.findByText('retry down')).toBeInTheDocument();
    expect(screen.queryByText(/重试队列为空/)).not.toBeInTheDocument();
  });

  it('data-gap query shows failure and never presents it as no gaps', async () => {
    api.getDataGaps.mockRejectedValue(new Error('gap down'));
    const { user } = renderWithProviders(<DataGapsPanel />);

    await user.click(screen.getByRole('button', { name: '查询缺失日期' }));

    await waitFor(() => expect(screen.getByText('gap down')).toBeInTheDocument());
    expect(screen.queryByText(/暂无缺失数据/)).not.toBeInTheDocument();
  });
});
