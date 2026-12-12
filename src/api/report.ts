import { apiClient } from './client';
import { normalizeReportDetail } from './report-detail';

export { ReportFormatError } from './report-detail';

// ── Enums ─────────────────────────────────────────────────────

export type ReportType = 'BACKTEST' | 'STOCK' | 'PORTFOLIO' | 'STRATEGY_RESEARCH';

export type ReportFormat = 'JSON' | 'HTML' | 'PDF';

export type ReportStatus = 'PENDING' | 'GENERATING' | 'COMPLETED' | 'FAILED';

// ── Report Model ──────────────────────────────────────────────

/**
 * Generation progress payload (v2). Only present while status is
 * `PENDING` / `GENERATING`. Backend emits stage transitions so the UI can
 * show fine-grained progress instead of a generic spinner.
 */
export type ReportProgress = {
  /** machine-readable stage key, e.g. 'loading' / 'computing' / 'rendering' / 'persisting' */
  stage: string;
  /** 0–100 (not 0–1) */
  percent: number;
  /** optional human-readable label, e.g. "渲染图表中" */
  label?: string | null;
  /** optional ETA seconds */
  etaSeconds?: number | null;
};

export type Report = {
  id: string;
  userId: number;
  type: ReportType;
  title: string;
  params: Record<string, unknown>;
  data: Record<string, unknown> | null;
  filePath: string | null;
  format: ReportFormat;
  status: ReportStatus;
  errorMessage: string | null;
  fileSize: number | null;
  createdAt: string;
  completedAt: string | null;
  // ── v2 optional fields (degrade gracefully if absent) ───────────
  /** Hash of canonicalised params, used for grouping versions of the same series */
  paramsHash?: string | null;
  /** Version number within the same (type, paramsHash) series, 1-indexed */
  version?: number | null;
  /** Machine-readable error code (see resources/format-error dictionary) */
  errorCode?: string | null;
  /** Generation progress, only when status is PENDING/GENERATING */
  progress?: ReportProgress | null;
  /** User markdown notes attached to this report */
  notes?: string | null;
  notesUpdatedAt?: string | null;
};

/** 只有经过内容校验和版本适配的详情才能进入查看器。 */
export type ReportDetail = Omit<Report, 'type' | 'data'> &
  (
    | { type: 'BACKTEST'; data: BacktestReportData | null }
    | { type: 'STOCK'; data: StockReportData | null }
    | { type: 'PORTFOLIO'; data: PortfolioReportData | null }
    | { type: 'STRATEGY_RESEARCH'; data: StrategyResearchReportData | null }
  );

export type ReportListItem = {
  id: string;
  type: ReportType;
  title: string;
  format: ReportFormat;
  status: ReportStatus;
  fileSize: number | null;
  createdAt: string;
  completedAt: string | null;
  // v2 optional
  paramsHash?: string | null;
  version?: number | null;
  errorCode?: string | null;
};

// ── Report Data Types ─────────────────────────────────────────

export type BacktestReportData = {
  strategy: {
    name: string;
    description: string | null;
    params: Record<string, unknown>;
  };
  metrics: {
    totalReturn: number | null;
    annualReturn: number | null;
    sharpe: number | null;
    maxDrawdown: number | null;
    winRate: number | null;
    profitLossRatio: number | null;
    tradeCount: number | null;
    calmarRatio: number | null;
    sortinoRatio: number | null;
    // ── v2 optional risk / benchmark metrics (null when missing) ──
    volatility?: number | null;
    downsideDeviation?: number | null;
    informationRatio?: number | null;
    beta?: number | null;
    alpha?: number | null;
    benchmarkReturn?: number | null;
    benchmarkAnnualReturn?: number | null;
    turnover?: number | null;
    hhi?: number | null;
  };
  navCurve: { date: string; nav: number }[];
  drawdownCurve: { date: string; drawdown: number }[];
  monthlyReturns: { month: string; return: number | null }[];
  trades: {
    date: string;
    tsCode: string;
    name: string | null;
    direction: 'BUY' | 'SELL';
    price: number;
    quantity: number;
    amount: number;
    pnl: number | null;
    // v2 optional
    commission?: number | null;
    slippage?: number | null;
    tax?: number | null;
    fillType?: 'OPEN' | 'CLOSE' | 'VWAP' | 'TWAP' | null;
  }[];
  endPositions: {
    tsCode: string;
    name: string | null;
    quantity: number;
    avgCost: number | null;
    marketValue: number | null;
    weight: number | null;
  }[];
  // ── v2 optional sections ─────────────────────────────────────
  benchmarkCurve?: { date: string; nav: number }[] | null;
  yearlyReturns?: { year: string; strategy: number; benchmark: number | null }[] | null;
};

export type StockReportData = {
  overview: {
    tsCode: string;
    name: string | null;
    industry: string | null;
    listDate: string | null;
    area: string | null;
  };
  priceHistory: {
    date: string;
    open: number | null;
    high: number | null;
    low: number | null;
    close: number | null;
    volume: number | null;
  }[];
  financialSummary: {
    period: string;
    roe: number | null;
    netProfitMargin: number | null;
    revenueYoyGrowth: number | null;
  }[];
  top10Holders: {
    holderName: string | null;
    holdAmount: number | null;
    holdRatio: number | null;
  }[];
  dividends: {
    endDate: string | null;
    divProc: string | null;
    cashDivTax: number | null;
    stkDiv: number | null;
  }[];
  // ── v2 optional sections ─────────────────────────────────────
  valuation?: {
    history: { date: string; pe: number | null; pb: number | null; ps: number | null }[];
    industryPercentile: { pe: number | null; pb: number | null; ps: number | null };
  } | null;
  peerComparison?: {
    industry: string;
    peers: {
      tsCode: string;
      name: string;
      marketCap: number | null;
      pe: number | null;
      pb: number | null;
      revenueGrowthYoy: number | null;
      netProfitGrowthYoy: number | null;
      roe: number | null;
    }[];
  } | null;
};

export type PortfolioReportData = {
  overview: {
    name: string;
    description: string | null;
    initialCash: number | null;
    totalMarketValue: number | null;
    totalCost: number | null;
    totalPnl: number | null;
    unrealizedPnl: number | null;
    holdingCount: number;
    createdAt: string;
  };
  holdings: {
    tsCode: string;
    name: string;
    quantity: number;
    avgCost: number;
    currentPrice: number | null;
    marketValue: number | null;
    pnlPct: number | null;
    weight: number | null;
    industry: string | null;
  }[];
  industryDistribution: {
    industry: string;
    stockCount: number;
    totalMarketValue: number | null;
    weight: number | null;
  }[];
  // ── v2 optional sections ─────────────────────────────────────
  attribution?: {
    byIndustry: { industry: string; contribution: number }[];
    byStock: { tsCode: string; name: string; contribution: number }[];
    totalReturn: number;
    benchmarkReturn: number | null;
  } | null;
  tracking?: {
    benchmark: string | null;
    trackingError: number | null;
    informationRatio: number | null;
    maxRelativeDrawdown: number | null;
    relativeNavCurve: { date: string; relative: number }[] | null;
  } | null;
};

export type StrategyResearchReportData = {
  title: string;
  generatedAt: string;
  sections: {
    overview: {
      strategyName: string;
      strategyType: string;
      description: string | null;
      backtestRunId: string;
      portfolioId: string | null;
      createdAt: string;
    };
    /** 策略研究采集器返回百分点（20 表示 20%），不是 0–1 比例。 */
    backtestPerformance: {
      totalReturn: number | null;
      annualReturn: number | null;
      sharpe: number | null;
      maxDrawdown: number | null;
      informationRatio: number | null;
      winRate: number | null;
      volatility: number | null;
      benchmarkTsCode: string | null;
      benchmarkComparison: {
        annualReturn: number | null;
        volatility: number | null;
        excessReturn: number | null;
      } | null;
    } | null;
    holdingsAnalysis: {
      topHoldings: {
        tsCode: string;
        stockName: string | null;
        /** 百分点。 */
        weight: number | null;
      }[];
      industryDistribution: {
        industry: string;
        /** 百分点。 */
        weight: number;
      }[];
      snapshotDate: string;
    } | null;
    riskAssessment: {
      maxDrawdown: number | null;
      volatility: number | null;
      beta: number | null;
      var95: number | null;
      concentrationHHI: number | null;
      violations: unknown[];
    } | null;
    tradeLogs: {
      recentLogs: {
        tsCode: string;
        stockName: string | null;
        action: string;
        quantity: number;
        price: number | null;
        reason: string;
        createdAt: string;
      }[];
      summary: Array<{
        action: string;
        reason: string;
        tsCode: string;
        stockName: string | null;
        _count: { id: number };
      }>;
    } | null;
  };
};

// ── Request Params ────────────────────────────────────────────

export type CreateBacktestReportParams = {
  runId: string;
  title?: string;
  format?: ReportFormat;
};

export type CreateStockReportParams = {
  tsCode: string;
  title?: string;
  format?: ReportFormat;
};

export type CreatePortfolioReportParams = {
  portfolioId: string;
  title?: string;
  format?: ReportFormat;
};

export type CreateStrategyResearchReportParams = {
  backtestRunId: string;
  strategyId?: string;
  portfolioId?: string;
  title?: string;
  format?: ReportFormat;
  sections?: {
    performance?: boolean;
    holdings?: boolean;
    riskAssessment?: boolean;
    tradeLog?: boolean;
  };
};

export type ListReportsParams = {
  type?: ReportType;
  keyword?: string;
  statuses?: ReportStatus[];
  page?: number;
  pageSize?: number;
};

export type ListReportsResult = {
  items: ReportListItem[];
  total: number;
  page: number;
  pageSize: number;
};

// ── API Functions ─────────────────────────────────────────────

/** 生成回测报告 */
export function createBacktestReport(params: CreateBacktestReportParams) {
  return apiClient.post<Report>('/api/report/backtest', params);
}

/** 生成个股研报 */
export function createStockReport(params: CreateStockReportParams) {
  return apiClient.post<Report>('/api/report/stock', params);
}

/** 生成组合报告 */
export function createPortfolioReport(params: CreatePortfolioReportParams) {
  return apiClient.post<Report>('/api/report/portfolio', params);
}

/** 生成策略研究报告 */
export function createStrategyResearchReport(params: CreateStrategyResearchReportParams) {
  return apiClient.post<Report>('/api/report/strategy-research', params);
}

/** 查询报告列表 */
export function listReports(params: ListReportsParams) {
  const { type, keyword, statuses, page, pageSize } = params;
  return apiClient.post<ListReportsResult>('/api/report/list', {
    type,
    ...(keyword?.trim() ? { keyword: keyword.trim() } : {}),
    ...(statuses?.length ? { statuses } : {}),
    page,
    pageSize,
  });
}

/** 获取报告详情 */
export function getReportDetail(params: { reportId: string }) {
  return apiClient
    .post<Report>('/api/report/detail', params)
    .then((report) => normalizeReportDetail(report));
}

/** 删除报告 */
export async function deleteReport(params: { reportId: string }) {
  const result = await apiClient.post<{ deleted: true } | null>('/api/report/delete', params);
  if (result?.deleted !== true) throw new Error('服务端未确认删除，请刷新列表核实');
  return result;
}

// ── Scheduled Reports ─────────────────────────────────────────

export type ReportScheduleFrequency = 'DAILY' | 'WEEKLY' | 'MONTHLY';

export type ReportSchedule = {
  id: string;
  userId: number;
  type: ReportType;
  title: string;
  params: Record<string, unknown>;
  format: ReportFormat;
  frequency: ReportScheduleFrequency;
  /** 六段 cron 表达式（秒 分 时 日 月 周），如 "0 0 18 * * 1-5"（工作日 18:00） */
  cronExpression: string;
  timeZone: 'Asia/Shanghai';
  enabled: boolean;
  lastRunAt: string | null;
  nextRunAt: string | null;
  createdAt: string;
  updatedAt: string;
  lastExecution?: ReportScheduleExecutionSummary | null;
};

export type ReportScheduleExecutionStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';

export type ReportScheduleExecutionSummary = {
  id: string;
  status: ReportScheduleExecutionStatus;
  errorMessage: string | null;
  reportId: string | null;
  completedAt: string | null;
};

export type CreateReportScheduleParams = {
  type: ReportType;
  title: string;
  params: Record<string, unknown>;
  format?: ReportFormat;
  frequency: ReportScheduleFrequency;
  cronExpression?: string;
  timeZone?: 'Asia/Shanghai';
};

export type UpdateReportScheduleParams = {
  scheduleId: string;
  type?: ReportType;
  title?: string;
  params?: Record<string, unknown>;
  format?: ReportFormat;
  frequency?: ReportScheduleFrequency;
  cronExpression?: string;
};

export type ReportScheduleExecution = {
  id: string;
  scheduleId: string;
  scheduledFor: string;
  availableAt: string;
  status: ReportScheduleExecutionStatus;
  attempt: number;
  maxAttempts: number;
  leaseOwner: string | null;
  leaseExpiresAt: string | null;
  reportId: string | null;
  errorMessage: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  queueState: 'enqueued' | 'existing' | 'pending';
};

export type ReportScheduleListResult = {
  items: ReportSchedule[];
  total: number;
  page: number;
  pageSize: number;
};

/** 查询定时报告列表 */
export async function listSchedules(
  params: { page?: number; pageSize?: number } = {}
): Promise<ReportScheduleListResult> {
  const result = await apiClient.post<ReportSchedule[] | ReportScheduleListResult>(
    '/api/report/schedules/list',
    params
  );

  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? 20;
  if (Array.isArray(result)) return { items: result, total: result.length, page, pageSize };
  if (result && Array.isArray(result.items) && Number.isInteger(result.total)) {
    return { ...result, page: result.page ?? page, pageSize: result.pageSize ?? pageSize };
  }

  throw new Error('定时报告列表响应格式错误');
}

/** 创建定时报告 */
export function createSchedule(params: CreateReportScheduleParams) {
  return apiClient.post<ReportSchedule>('/api/report/schedules/create', params);
}

/** 更新定时报告 */
export function updateSchedule(params: UpdateReportScheduleParams) {
  return apiClient.post<ReportSchedule>('/api/report/schedules/update', params);
}

/** 暂停定时报告 */
export function pauseSchedule(params: { scheduleId: string }) {
  return apiClient.post<ReportSchedule>('/api/report/schedules/pause', params);
}

/** 恢复定时报告 */
export function resumeSchedule(params: { scheduleId: string }) {
  return apiClient.post<ReportSchedule>('/api/report/schedules/resume', params);
}

/** 删除定时报告 */
export function deleteSchedule(params: { scheduleId: string }) {
  return apiClient.post<{ deleted: true }>('/api/report/schedules/delete', params);
}

/** 立即执行一次定时报告 */
export function runScheduleNow(params: { scheduleId: string }) {
  return apiClient.post<ReportScheduleExecution>('/api/report/schedules/run', params);
}
