import type { Strategy } from 'src/api/strategy';
import type { ModelRoutingSummary } from 'src/api/model-provider';
import type { NewsCoverageResponse, NewsArticleDetailResponse } from 'src/api/news';
import type {
  WalkForwardRunDetail,
  ComparisonGroupDetail,
  BacktestRunDetailResponse,
} from 'src/api/backtest';
import type {
  ScreenerSubscription,
  SubscriptionLogResult,
  SubscriptionMetricCatalog,
} from 'src/api/screener-subscription';

import { newsHighlightsMock } from './contract-mocks';

const createdAt = '2026-08-12T07:30:00.000Z';
const completedAt = '2026-08-12T07:32:00.000Z';
const startDate = '2025-01-02';
const endDate = '2026-08-11';
const benchmarkTsCode = '000300.SH';

// 固定演示数据仅代表已存的研究任务，不把空详情解释成真实交易结果。
export const runDetailMock = {
  runId: 'demo-run-1',
  jobId: null,
  name: '示例 · 选股器轮动',
  status: 'COMPLETED',
  progress: 100,
  failedReason: null,
  strategyType: 'SCREENING_ROTATION',
  strategyConfig: { rankBy: 'totalMv', rankOrder: 'desc', topN: 20, minDaysListed: 60 },
  startDate,
  endDate,
  benchmarkTsCode,
  universe: 'HS300',
  initialCapital: 1000000,
  rebalanceFrequency: 'MONTHLY',
  priceMode: 'NEXT_OPEN',
  summary: {
    totalReturn: 0.06,
    annualizedReturn: null,
    benchmarkReturn: 0.04,
    excessReturn: 0.02,
    maxDrawdown: null,
    sharpeRatio: null,
    sortinoRatio: null,
    calmarRatio: null,
    volatility: null,
    alpha: null,
    beta: null,
    informationRatio: null,
    winRate: null,
    turnoverRate: null,
    tradeCount: null,
  },
  createdAt,
  startedAt: createdAt,
  completedAt,
} satisfies BacktestRunDetailResponse;

export const walkForwardDetailMock = {
  wfRunId: 'demo-wf-1',
  name: '示例 · 滚动验证',
  status: 'COMPLETED',
  progress: 100,
  failedReason: null,
  baseStrategyType: 'SCREENING_ROTATION',
  fullStartDate: startDate,
  fullEndDate: endDate,
  inSampleDays: 120,
  outOfSampleDays: 60,
  stepDays: 60,
  optimizeMetric: 'SHARPE_RATIO',
  windowCount: 0,
  completedWindows: 0,
  windows: [],
  oosAnnualizedReturn: null,
  oosSharpeRatio: null,
  oosMaxDrawdown: null,
  isOosReturnVsIs: null,
  createdAt,
  completedAt,
} satisfies WalkForwardRunDetail;

export const comparisonDetailMock = {
  groupId: 'demo-group-1',
  name: '示例 · 策略对比',
  status: 'COMPLETED',
  startDate,
  endDate,
  benchmarkTsCode,
  metrics: [],
  failures: [],
  progress: 100,
  createdAt,
  completedAt,
} satisfies ComparisonGroupDetail;

export const newsCoverageMock = {
  generatedAt: newsHighlightsMock.generatedAt,
  overallStatus: 'READY',
  dataThrough: newsHighlightsMock.dataThrough,
  partial: false,
  warnings: [],
  feeds: [],
} satisfies NewsCoverageResponse;
export const newsDetailMock = {
  ...newsHighlightsMock.items[0],
  alternateUrls: [],
  sources: { items: [], total: 0, truncated: false },
  revisions: { items: [], total: 0, truncated: false },
  coverage: newsCoverageMock,
} satisfies NewsArticleDetailResponse;

export const routingMock = {
  activeDeployments: 0,
  verifiedConnections: 0,
  failedProbes: 0,
  configurationIssues: 0,
  activeVersion: null,
  hasUnpublishedChanges: false,
} satisfies ModelRoutingSummary;

export const catalogMock = {
  catalogVersion: 'demo-1',
  metrics: [
    {
      id: 'stock.minDvTtm',
      source: 'STOCK',
      filterKey: 'minDvTtm',
      category: '估值',
      label: '最低股息率',
      description: '近十二个月股息率下限',
      valueType: 'PERCENT',
      version: 1,
      unit: '%',
      operators: ['GTE'],
      min: 0,
      precision: 2,
      availability: 'ENABLED',
      requiredDataSets: ['daily_basic'],
      semanticsVersion: '1',
    },
  ],
} satisfies SubscriptionMetricCatalog;
export const subscriptionMock = {
  id: 1,
  name: '示例 · 高股息',
  strategyId: null,
  filters: { minDvTtm: 3 },
  sortBy: null,
  sortOrder: null,
  ruleType: 'STOCK_SCREENING',
  ruleVersion: 1,
  ruleSpec: {
    type: 'STOCK_SCREENING',
    version: 1,
    universe: { type: 'ALL_A', excludeSt: true, excludeSuspended: true, excludeBse: false },
    filters: { minDvTtm: 3 },
  },
  frequency: 'DAILY',
  status: 'PAUSED',
  lastRunAt: null,
  lastRunResult: null,
  lastMatchCodes: [],
  consecutiveFails: 0,
  createdAt,
  updatedAt: createdAt,
} satisfies ScreenerSubscription;
export const subscriptionLogsMock = {
  logs: [],
  total: 0,
  page: 1,
  pageSize: 20,
} satisfies SubscriptionLogResult;

export const strategyDetailMock = {
  id: 'mock-strategy-1',
  name: '示例 · 选股轮动',
  userId: 1,
  strategyType: runDetailMock.strategyType,
  strategyConfig: runDetailMock.strategyConfig,
  description: '用演示回测的参数查看策略配置',
  tags: ['示例'],
  backtestDefaults: null,
  version: 1,
  isPublic: false,
  createdAt,
  updatedAt: completedAt,
} satisfies Strategy;
