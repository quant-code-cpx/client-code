import { act, screen, waitFor } from '@testing-library/react';

import { deferred } from 'src/test/deferred';
import { tushareSyncApi } from 'src/api/tushare-sync';
import { render, renderWithProviders } from 'src/test/test-utils';

import { SyncLogTab } from '../sync-log-tab';

vi.mock('src/components/scrollbar', () => ({
  Scrollbar: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('src/components/date-picker', () => ({
  DatePicker: ({ label, value }: { label: string; value: { format: () => string } | null }) => (
    <input aria-label={label} value={value?.format() ?? ''} readOnly />
  ),
}));

vi.mock('src/api/tushare-sync', async (importOriginal) => {
  // eslint-disable-next-line @typescript-eslint/consistent-type-imports
  const actual = await importOriginal<typeof import('src/api/tushare-sync')>();
  return {
    ...actual,
    tushareSyncApi: {
      ...actual.tushareSyncApi,
      getSyncLogs: vi.fn(),
      getSyncLogsSummary: vi.fn(),
    },
  };
});

describe('SyncLogTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(tushareSyncApi.getSyncLogsSummary).mockResolvedValue([]);
    vi.mocked(tushareSyncApi.getSyncLogs).mockResolvedValue({
      total: 0,
      page: 1,
      pageSize: 20,
      items: [],
    });
  });

  it('旧的同步日志与汇总请求不得覆盖新过滤结果', async () => {
    const old = deferred<Awaited<ReturnType<typeof tushareSyncApi.getSyncLogs>>>();
    const oldSummary = deferred<Awaited<ReturnType<typeof tushareSyncApi.getSyncLogsSummary>>>();
    const getLogs = vi.mocked(tushareSyncApi.getSyncLogs);
    const getSummary = vi.mocked(tushareSyncApi.getSyncLogsSummary);
    getSummary.mockReturnValueOnce(oldSummary.promise);
    getLogs.mockReturnValueOnce(old.promise);
    const { rerender } = render(<SyncLogTab initialFilters={{ task: 'A' }} />);
    rerender(<SyncLogTab initialFilters={{ task: 'AB' }} refreshKey={1} />);
    await screen.findByText('暂无同步日志记录');
    expect(getLogs.mock.calls[0][1]?.aborted).toBe(true);
    expect(getLogs.mock.calls.map(([query]) => query.task)).toEqual(['A', 'AB']);
    expect(getSummary.mock.calls[0][0]?.aborted).toBe(true);
    await act(async () => {
      old.resolve({
        items: [
          {
            id: 7,
            task: 'A',
            status: 'FAILED',
            message: '旧日志',
            tradeDate: null,
            payload: null,
            startedAt: '2026-01-01T00:00:00Z',
            finishedAt: null,
          },
        ],
        page: 1,
        pageSize: 20,
        total: 33,
      });
      oldSummary.reject(new Error('旧摘要错误'));
    });
    expect(screen.queryByText('旧摘要错误')).not.toBeInTheDocument();
    expect(screen.queryByText('旧日志')).not.toBeInTheDocument();
    expect(screen.getByText('暂无同步日志记录')).toBeInTheDocument();
    expect(screen.getByText(/共 0 条/)).toBeInTheDocument();
  });

  it('[OPS-B08] deep-link filters remain visible and are applied to the request', async () => {
    renderWithProviders(
      <SyncLogTab
        initialFilters={{
          task: 'DAILY',
          status: 'FAILED',
          startDate: '2026-08-08',
          endDate: '2026-08-08',
        }}
      />
    );

    await waitFor(() => {
      expect(tushareSyncApi.getSyncLogs).toHaveBeenCalledWith(
        {
          task: 'DAILY',
          status: 'FAILED',
          startDate: '2026-08-08',
          endDate: '2026-08-08',
          page: 1,
          pageSize: 20,
        },
        expect.any(AbortSignal)
      );
    });
    expect(screen.getByRole('textbox', { name: '任务类型' })).toHaveValue('DAILY');
    expect(screen.getByRole('combobox', { name: '状态' })).toHaveTextContent('失败');
  });
});
