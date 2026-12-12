import { getScanJob, getEventCalendar, scanSignalsAsync, previewSignalRule } from '../event-study';

const authEpochs = vi.hoisted(() => ({ token: 1, session: 1 }));

vi.mock('../client', () => ({
  apiClient: {
    post: vi.fn(),
  },
  tokenStorage: {
    getEpoch: vi.fn(() => authEpochs.token),
    getSessionEpoch: vi.fn(() => authEpochs.session),
  },
}));

import { apiClient } from '../client';

const mockPost = vi.mocked(apiClient.post);

beforeEach(() => {
  vi.clearAllMocks();
  authEpochs.token = 1;
  authEpochs.session = 1;
});

describe('event calendar single-flight', () => {
  it('[REG] StrictMode 并发重放相同日期范围时只发送一个 POST', async () => {
    type CalendarResult = Awaited<ReturnType<typeof getEventCalendar>>;
    let resolveRequest!: (value: CalendarResult) => void;
    const pending = new Promise<CalendarResult>((resolve) => {
      resolveRequest = resolve;
    });
    mockPost.mockReturnValueOnce(pending);
    const params = { startDate: '20260621', endDate: '20260820' };

    const first = getEventCalendar(params);
    const replayed = getEventCalendar({ ...params });

    expect(replayed).toBe(first);
    expect(mockPost).toHaveBeenCalledTimes(1);
    expect(mockPost).toHaveBeenCalledWith('/api/event-study/events/calendar', params);

    resolveRequest({ cells: [] });
    await Promise.all([first, replayed]);
  });

  it('不同日期范围保持为独立请求', async () => {
    mockPost.mockResolvedValue({ cells: [] });

    await Promise.all([
      getEventCalendar({ startDate: '20260621', endDate: '20260820' }),
      getEventCalendar({ startDate: '20260622', endDate: '20260820' }),
    ]);

    expect(mockPost).toHaveBeenCalledTimes(2);
  });

  it('失败后清理在途请求，允许重试', async () => {
    mockPost.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce({ cells: [] });
    const params = { startDate: '20260621', endDate: '20260820' };

    await expect(getEventCalendar(params)).rejects.toThrow('network');
    await expect(getEventCalendar(params)).resolves.toEqual({ cells: [] });

    expect(mockPost).toHaveBeenCalledTimes(2);
  });

  it('认证会话切换后相同日历参数也使用新请求，并取消旧会话结果', async () => {
    type CalendarResult = Awaited<ReturnType<typeof getEventCalendar>>;
    let resolveOldRequest!: (value: CalendarResult) => void;
    const oldPending = new Promise<CalendarResult>((resolve) => {
      resolveOldRequest = resolve;
    });
    mockPost.mockReturnValueOnce(oldPending).mockResolvedValueOnce({ cells: [{ session: 'new' }] });
    const params = { startDate: '20260621', endDate: '20260820' };

    const first = getEventCalendar(params);
    const firstOutcome = first.then(
      () => 'resolved',
      (error: Error) => error.name
    );
    authEpochs.token += 1;
    authEpochs.session += 1;
    const second = getEventCalendar({ ...params });
    resolveOldRequest({ cells: [{ session: 'old' }] } as unknown as CalendarResult);

    await expect(second).resolves.toEqual({ cells: [{ session: 'new' }] });
    expect(await firstOutcome).toBe('AbortError');
    expect(second).not.toBe(first);
    expect(mockPost).toHaveBeenCalledTimes(2);
  });
});

it.each([
  ['FORECAST', 'annDate'],
  ['SHARE_FLOAT', 'floatDate'],
  ['DIVIDEND_EX', 'exDate'],
  ['DISCLOSURE', 'actualDate'],
] as const)('按 %s 原始日期字段预览', async (eventType, field) => {
  mockPost.mockResolvedValueOnce({
    total: 360,
    sampledCount: 200,
    matchCount: 1,
    distribution: {},
    samples: [{ tsCode: '600000.SH', [field]: '2026-08-11T00:00:00.000Z' }],
  });
  const data = await previewSignalRule({ eventType, conditions: {} });
  expect(data).toMatchObject({
    total: 360,
    sampledCount: 200,
    samples: [{ tsCode: '600000.SH', name: null, eventDate: '20260811' }],
  });
});

it('扫描使用异步回执和任务状态两种契约，取消信号只传输给查询', async () => {
  const controller = new AbortController();
  const tradeDate = '20260812';
  const jobId = 'scan-42';
  const receipt = { tradeDate, jobId, status: 'QUEUED' };
  const completed = {
    tradeDate,
    jobId,
    status: 'COMPLETED',
    state: 'completed',
    progress: 100,
    result: { tradeDate, signalsGenerated: 12, completedAt: '2026-08-12T08:00:00Z' },
    failedReason: null,
    createdAt: null,
    processedAt: null,
    finishedAt: null,
  };
  mockPost.mockResolvedValueOnce(receipt).mockResolvedValueOnce(completed);
  await expect(scanSignalsAsync({ tradeDate })).resolves.toEqual(receipt);
  expect(mockPost).toHaveBeenNthCalledWith(1, '/api/event-study/signal-rules/scan/async', {
    tradeDate,
  });
  await expect(getScanJob(jobId, controller.signal)).resolves.toEqual(completed);
  expect(mockPost).toHaveBeenNthCalledWith(
    2,
    '/api/event-study/signal-rules/scan/jobs/get',
    { jobId },
    controller.signal
  );
});
