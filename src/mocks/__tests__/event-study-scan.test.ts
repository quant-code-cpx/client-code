import {
  getMockEvents,
  getMockScanJob,
  startMockScanJob,
  getMockEventSchema,
} from '../event-study-mocks';

it('演示扫描保留交易日，运行和完成均使用真实任务 DTO 格式', () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date('2026-08-12T08:00:00Z'));
    const tradeDate = '20260811';
    const receipt = startMockScanJob(tradeDate);
    expect(receipt).toMatchObject({ status: 'QUEUED', tradeDate });
    expect(getMockScanJob(receipt.jobId)).toMatchObject({
      status: 'RUNNING',
      state: 'active',
      tradeDate,
      progress: 10,
      result: null,
      failedReason: null,
    });
    vi.advanceTimersByTime(4000);
    expect(getMockScanJob(receipt.jobId)).toMatchObject({
      status: 'COMPLETED',
      state: 'completed',
      tradeDate,
      progress: 100,
      result: { tradeDate, signalsGenerated: 7, completedAt: '2026-08-12T08:00:04.000Z' },
      failedReason: null,
    });
    expect(getMockScanJob('missing')).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

it('演示事件先按代码及日期包含两端过滤，随后分页并保留真实字段名', () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date('2026-08-12T08:00:00Z'));
    const filters = { tsCode: '600519.SH', startDate: '20260801', endDate: '20260811' };
    const first = getMockEvents('FORECAST', 0, 1, filters);
    const second = getMockEvents('FORECAST', 1, 1, filters);
    expect(first).toMatchObject({
      total: 2,
      items: [{ tsCode: '600519.SH', annDate: '20260811', pChangeMin: expect.any(Number) }],
    });
    expect(second).toMatchObject({
      total: 2,
      items: [{ tsCode: '600519.SH', annDate: '20260801' }],
    });
    expect(getMockEvents('DISCLOSURE', 0, 1, filters)).toMatchObject({
      items: [{ actualDate: '20260811' }],
    });
    expect(getMockEventSchema('DISCLOSURE').fields.map((f) => f.name)).toEqual([
      'actualDate',
      'period',
    ]);
  } finally {
    vi.useRealTimers();
  }
});
