import { apiClient } from '../client';
import {
  listReports,
  deleteReport,
  listSchedules,
  pauseSchedule,
  createSchedule,
  deleteSchedule,
  resumeSchedule,
  runScheduleNow,
  updateSchedule,
  getReportDetail,
} from '../report';

import type { ReportSchedule } from '../report';

vi.mock('../client', () => ({
  apiClient: {
    post: vi.fn(),
  },
}));

const schedule: ReportSchedule = {
  id: 'schedule-1',
  userId: 1,
  type: 'BACKTEST',
  title: '每日回测报告',
  params: {},
  format: 'PDF',
  frequency: 'DAILY',
  cronExpression: '0 0 18 * * 1-5',
  timeZone: 'Asia/Shanghai',
  enabled: true,
  lastRunAt: null,
  nextRunAt: null,
  createdAt: '2026-07-11T00:00:00.000Z',
  updatedAt: '2026-07-11T00:00:00.000Z',
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('报告列表筛选契约', () => {
  it('提交类型、关键词和多选状态，过滤未开放的参数', async () => {
    const input = {
      type: 'PORTFOLIO' as const,
      keyword: '  动量  ',
      statuses: ['COMPLETED' as const, 'FAILED' as const],
      page: 1,
      pageSize: 10,
      groupBy: 'paramsHash',
      from: '20260101',
      to: '20260201',
    };
    await listReports(input);
    expect(apiClient.post).toHaveBeenCalledWith('/api/report/list', {
      type: 'PORTFOLIO',
      keyword: '动量',
      statuses: ['COMPLETED', 'FAILED'],
      page: 1,
      pageSize: 10,
    });
  });

  it('无关键词或状态时保持兼容', async () => {
    await listReports({ type: 'STOCK', keyword: '  ', statuses: [], page: 2, pageSize: 5 });
    expect(apiClient.post).toHaveBeenCalledWith('/api/report/list', {
      type: 'STOCK',
      page: 2,
      pageSize: 5,
    });
  });
});

describe('report schedule mutation contracts', () => {
  it('routes create, update, state changes, deletion, and immediate execution through POST', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({});
    const create = {
      type: 'BACKTEST' as const,
      title: '每日回测报告',
      params: { runId: 'run-1' },
      format: 'PDF' as const,
      frequency: 'DAILY' as const,
      cronExpression: '0 0 18 * * 1-5',
    };

    await createSchedule(create);
    await updateSchedule({ scheduleId: 'schedule-1', title: '收盘报告' });
    await pauseSchedule({ scheduleId: 'schedule-1' });
    await resumeSchedule({ scheduleId: 'schedule-1' });
    await deleteSchedule({ scheduleId: 'schedule-1' });
    await runScheduleNow({ scheduleId: 'schedule-1' });

    expect(vi.mocked(apiClient.post).mock.calls).toEqual([
      ['/api/report/schedules/create', create],
      ['/api/report/schedules/update', { scheduleId: 'schedule-1', title: '收盘报告' }],
      ['/api/report/schedules/pause', { scheduleId: 'schedule-1' }],
      ['/api/report/schedules/resume', { scheduleId: 'schedule-1' }],
      ['/api/report/schedules/delete', { scheduleId: 'schedule-1' }],
      ['/api/report/schedules/run', { scheduleId: 'schedule-1' }],
    ]);
  });

  it('forwards schedule pagination in the request body', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ items: [], total: 0, page: 2, pageSize: 50 });

    await expect(listSchedules({ page: 2, pageSize: 50 })).resolves.toEqual({
      items: [],
      total: 0,
      page: 2,
      pageSize: 50,
    });
    expect(apiClient.post).toHaveBeenCalledWith('/api/report/schedules/list', {
      page: 2,
      pageSize: 50,
    });
  });
});

describe('listSchedules', () => {
  it('extracts items from the backend list response', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ items: [schedule], total: 1 });

    await expect(listSchedules()).resolves.toEqual({
      items: [schedule],
      total: 1,
      page: 1,
      pageSize: 20,
    });
    expect(apiClient.post).toHaveBeenCalledWith('/api/report/schedules/list', {});
  });

  it('keeps compatibility with a legacy array response', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce([schedule]);

    await expect(listSchedules()).resolves.toEqual({
      items: [schedule],
      total: 1,
      page: 1,
      pageSize: 20,
    });
  });

  it('rejects an invalid response instead of passing it to the view', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ schedules: [] });

    await expect(listSchedules()).rejects.toThrow('定时报告列表响应格式错误');
  });
});

describe('getReportDetail data adapters', () => {
  it('normalizes the backend backtest report schema used by the viewer', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      ...baseReport,
      type: 'BACKTEST',
      data: {
        strategy: {
          name: '双均线',
          params: { fast: 5 },
          startDate: '2026-01-01',
          endDate: '2026-06-30',
          benchmark: '000300.SH',
          initialCapital: 1000000,
        },
        metrics: {
          totalReturn: 0.2,
          annualizedReturn: 0.12,
          benchmarkReturn: 0.08,
          excessReturn: 0.12,
          maxDrawdown: -0.1,
          sharpeRatio: 1.3,
          sortinoRatio: null,
          calmarRatio: 1.2,
          winRate: 0.55,
          tradeCount: 8,
          volatility: 0.18,
          alpha: 0.02,
          beta: 0.9,
        },
        navCurve: { dates: ['2026-01-02'], navValues: [1.02], benchmarkValues: [1.01] },
        drawdownCurve: { dates: ['2026-01-02'], values: [-0.01] },
        monthlyReturns: [{ year: 2026, month: 1, return: 0.02 }],
        trades: [
          {
            date: '2026-01-02',
            tsCode: '000001.SZ',
            side: 'BUY',
            price: 10,
            quantity: 100,
            amount: 1000,
          },
        ],
        endPositions: [{ tsCode: '000001.SZ', quantity: 100, weight: 0.5, unrealizedPnl: 20 }],
      },
    });

    const report = await getReportDetail({ reportId: 'report-1' });
    if (report.type !== 'BACKTEST' || !report.data) throw new Error('缺少报告');
    const { data } = report;

    expect(data.metrics.annualReturn).toBe(0.12);
    expect(data.metrics.sharpe).toBe(1.3);
    expect(data.metrics.profitLossRatio).toBeNull();
    expect(data.navCurve).toEqual([{ date: '2026-01-02', nav: 1.02 }]);
    expect(data.monthlyReturns).toEqual([{ month: '2026-01', return: 0.02 }]);
    expect(data.trades[0]).toEqual(expect.objectContaining({ direction: 'BUY', name: null }));
    expect(data.endPositions[0]).toEqual(
      expect.objectContaining({ avgCost: null, marketValue: null })
    );
  });

  it('does not infer floating PnL from a total or an incomplete snapshot', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      ...baseReport,
      type: 'PORTFOLIO',
      data: { overview: { totalCost: null, totalMarketValue: 9800, totalPnl: 800 } },
    });
    const report = await getReportDetail({ reportId: 'report-2' });
    if (report.type !== 'PORTFOLIO') throw new Error('报告类型错误');
    expect(report.data?.overview).toMatchObject({ unrealizedPnl: null, totalPnl: 800 });
  });

  it('normalizes backend portfolio cost/count fields without inventing unavailable values', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      ...baseReport,
      type: 'PORTFOLIO',
      data: {
        overview: {
          id: 'portfolio-1',
          name: '研究组合',
          description: null,
          totalMarketValue: 120000,
          totalCost: 100000,
          totalPnl: -800,
          createdAt: '2026-01-01',
        },
        holdings: [
          {
            tsCode: '000001.SZ',
            name: '平安银行',
            quantity: 100,
            costPrice: 10,
            currentPrice: 12,
            marketValue: 1200,
            weight: 1,
            pnl: 200,
            pnlPct: 0.2,
          },
        ],
        industryDistribution: [{ industry: '银行', weight: 1, count: 1 }],
      },
    });

    const report = await getReportDetail({ reportId: 'report-2' });
    if (report.type !== 'PORTFOLIO' || !report.data) throw new Error('缺少报告');
    const { data } = report;

    expect(data.overview).toEqual(
      expect.objectContaining({
        initialCash: null,
        totalPnl: -800,
        unrealizedPnl: 20000,
        holdingCount: 1,
      })
    );
    expect(data.holdings[0]).toEqual(expect.objectContaining({ avgCost: 10, industry: null }));
    expect(data.industryDistribution[0]).toEqual({
      industry: '银行',
      stockCount: 1,
      totalMarketValue: null,
      weight: 1,
    });
  });

  it('normalizes the backend stock parallel arrays and preserves nullable fields', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      ...baseReport,
      type: 'STOCK',
      data: {
        overview: {
          tsCode: '000001.SZ',
          name: null,
          industry: '银行',
          listDate: '1991-04-03',
          area: null,
        },
        priceHistory: {
          dates: ['2026-01-02', '2026-01-05'],
          opens: [10, 10.5],
          highs: [10.8, 11],
          lows: [9.9, 10.2],
          closes: [10.6],
          volumes: [1000, 1200],
        },
        technicalIndicators: null,
        financialSummary: {
          periods: ['2025-12-31'],
          roe: [12.5],
          netProfitMargin: [null],
          revenueYoyGrowth: [8.2],
        },
        top10Holders: [{ holderName: null, holdAmount: null, holdRatio: 9.99 }],
        dividends: [{ endDate: null, divProc: '实施', cashDivTax: null, stkDiv: 0.1 }],
      },
    });

    const report = await getReportDetail({ reportId: 'report-stock' });
    if (report.type !== 'STOCK' || !report.data) throw new Error('缺少报告');
    const { data } = report;

    expect(data.overview).toEqual({
      tsCode: '000001.SZ',
      name: null,
      industry: '银行',
      listDate: '1991-04-03',
      area: null,
    });
    expect(data.priceHistory).toEqual([
      expect.objectContaining({ date: '2026-01-02', close: 10.6 }),
      expect.objectContaining({ date: '2026-01-05', close: null }),
    ]);
    expect(data.financialSummary[0]).toEqual({
      period: '2025-12-31',
      roe: 12.5,
      netProfitMargin: null,
      revenueYoyGrowth: 8.2,
    });
    expect(data.top10Holders[0]).toEqual({
      holderName: null,
      holdAmount: null,
      holdRatio: 9.99,
    });
    expect(data.dividends[0]).toEqual({
      endDate: null,
      divProc: '实施',
      cashDivTax: null,
      stkDiv: 0.1,
    });
  });
});

const baseReport = {
  id: 'report-1',
  userId: 1,
  title: '测试报告',
  params: {},
  filePath: null,
  format: 'JSON',
  status: 'COMPLETED',
  errorMessage: null,
  fileSize: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  completedAt: '2026-01-01T00:01:00.000Z',
} as const;

describe('报告详情契约', () => {
  it.each(['BACKTEST', 'STOCK', 'PORTFOLIO', 'STRATEGY_RESEARCH'])(
    '%s 生成中或文件报告允许无 JSON 内容',
    async (type) => {
      for (const fields of [
        { status: 'PENDING' },
        { status: 'GENERATING' },
        { status: 'FAILED' },
        { format: 'PDF' },
      ]) {
        vi.mocked(apiClient.post).mockResolvedValueOnce({
          ...baseReport,
          type,
          data: null,
          ...fields,
        });
        await expect(getReportDetail({ reportId: 'report-1' })).resolves.toMatchObject({
          type,
          data: null,
          ...fields,
        });
      }
    }
  );

  it.each([
    ['BACKTEST', { navCurve: [] }],
    ['BACKTEST', { strategy: { name: '测试' }, metrics: {}, navCurve: [], trades: [{}] }],
    ['STOCK', { priceHistory: [] }],
    [
      'STOCK',
      { overview: { tsCode: '000001.SZ' }, priceHistory: [{ date: '2026-01-05', close: {} }] },
    ],
    ['PORTFOLIO', { overview: { initialCash: 100 } }],
    ['PORTFOLIO', { overview: { name: '组合' }, holdings: [null] }],
    ['STRATEGY_RESEARCH', { sections: { overview: {}, tradeLogs: [] } }],
    ['STRATEGY_RESEARCH', null],
    ['UNKNOWN', {}],
  ])('拒绝残缺或未知的 %s 快照', async (type, data) => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ ...baseReport, type, data });
    await expect(getReportDetail({ reportId: 'report-1' })).rejects.toThrow(/报告数据格式异常/);
  });

  it('按行保存的旧版回测保留净值、回撤、零收益和成交方向', async () => {
    const data = {
      strategy: { name: '策略', description: '历史策略', params: {} },
      metrics: { annualReturn: 0, sharpe: null },
      navCurve: [{ date: '2025-02-01', nav: 1 }],
      drawdownCurve: [{ date: '2025-02-01', drawdown: 0 }],
      monthlyReturns: [
        { month: '2025-02', return: 0 },
        { month: '2025-03', return: null },
      ],
      trades: [
        {
          date: '2025-02-01',
          tsCode: '000001.SZ',
          name: '平安银行',
          direction: 'BUY',
          price: 10,
          quantity: 100,
          amount: 1000,
          pnl: null,
        },
      ],
    };
    vi.mocked(apiClient.post).mockResolvedValueOnce({ ...baseReport, type: 'BACKTEST', data });
    await expect(getReportDetail({ reportId: 'report-1' })).resolves.toMatchObject({ data });
  });

  it('旧版股票行保持零成交量且补齐缺测数据', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      ...baseReport,
      type: 'STOCK',
      data: {
        overview: { tsCode: '000001.SZ' },
        priceHistory: [{ date: '2025-02-01', volume: 0 }],
        financialSummary: [{ period: '2025Q1', roe: 0 }],
      },
    });
    await expect(getReportDetail({ reportId: 'report-1' })).resolves.toMatchObject({
      data: {
        priceHistory: [{ date: '2025-02-01', volume: 0, close: null }],
        financialSummary: [{ period: '2025Q1', roe: 0, netProfitMargin: null }],
        dividends: [],
      },
    });
  });

  it('旧版组合保留明确为空的浮动盈亏，不重复推算', async () => {
    const data = {
      overview: {
        name: '组合',
        totalCost: 1,
        totalMarketValue: 2,
        initialCash: 3,
        unrealizedPnl: null,
      },
      holdings: [{ tsCode: '000001.SZ', quantity: 100, avgCost: 10, industry: '银行' }],
      industryDistribution: [{ industry: '银行', stockCount: 1, weight: 0 }],
    };
    vi.mocked(apiClient.post).mockResolvedValueOnce({ ...baseReport, type: 'PORTFOLIO', data });
    await expect(getReportDetail({ reportId: 'report-1' })).resolves.toMatchObject({ data });
  });

  it('策略研究保留采集器的百分点单位和日志，旧快照缺省的可选章节置空', async () => {
    const base = {
      title: '策略研究报告',
      generatedAt: '2025-01-02 12:10',
      sections: {
        overview: {
          strategyName: '策略',
          strategyType: 'MACD',
          backtestRunId: 'r',
          createdAt: '2025-01-02 12:10',
        },
      },
    };
    const data = {
      ...base,
      sections: {
        ...base.sections,
        backtestPerformance: {
          totalReturn: 20,
          benchmarkComparison: { annualReturn: 15, volatility: null },
        },
        holdingsAnalysis: {
          snapshotDate: '2025-01-02',
          topHoldings: [{ tsCode: '000001.SZ', weight: 50 }],
          industryDistribution: [{ industry: '银行', weight: 50 }],
        },
        riskAssessment: { beta: 0, violations: [] },
        tradeLogs: {
          recentLogs: [
            {
              tsCode: '000001.SZ',
              action: 'BUY',
              quantity: 100,
              price: null,
              reason: 'MANUAL',
              createdAt: '2025-01-02 12:10',
            },
          ],
          summary: [],
        },
      },
    };
    vi.mocked(apiClient.post)
      .mockResolvedValueOnce({ ...baseReport, type: 'STRATEGY_RESEARCH', data })
      .mockResolvedValueOnce({ ...baseReport, type: 'STRATEGY_RESEARCH', data: base });
    await expect(getReportDetail({ reportId: 'report-1' })).resolves.toMatchObject({ data });
    await expect(getReportDetail({ reportId: 'report-1' })).resolves.toMatchObject({
      data: {
        sections: {
          tradeLogs: null,
          backtestPerformance: null,
          riskAssessment: null,
          holdingsAnalysis: null,
        },
      },
    });
  });
});

describe('删除报告', () => {
  it.each([null, {}, { deleted: false }, { deleted: 'true' }])(
    '未确认删除时拒绝成功提示 %j',
    async (data) => {
      vi.mocked(apiClient.post).mockResolvedValueOnce(data);
      await expect(deleteReport({ reportId: 'report-1' })).rejects.toThrow('服务端未确认删除');
    }
  );

  it('仅接受明确的删除确认', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ deleted: true });
    await expect(deleteReport({ reportId: 'report-1' })).resolves.toEqual({ deleted: true });
  });
});
