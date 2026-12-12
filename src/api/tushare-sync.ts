import { apiClient, tokenStorage } from './client';

// ----------------------------------------------------------------------
// 类型定义（对应后端 tushare-admin 接口）
// ----------------------------------------------------------------------

export type TushareSyncMode = 'incremental' | 'full';

export type TushareSyncCategory =
  | 'basic'
  | 'market'
  | 'financial'
  | 'moneyflow'
  | 'factor'
  | 'alternative'
  | 'fund'
  | 'macro'
  | 'option';

export type TushareSyncStatus = 'SUCCESS' | 'FAILED' | 'SKIPPED';

export type TushareSyncRetryStatus = 'PENDING' | 'RETRYING' | 'SUCCEEDED' | 'EXHAUSTED';

export type TushareSyncSchedule = {
  cron: string;
  timeZone: string;
  /** 人类可读的定时描述，如"交易日盘后同步" */
  description: string;
  tradingDayOnly: boolean;
};

/** 单个同步任务计划 */
export type TushareSyncPlan = {
  task: string;
  label: string;
  category: TushareSyncCategory;
  description?: string;
  paused?: boolean;
  lastStatus?: string | null;
  lastSyncAt?: string | null;
  consecutiveFailures?: number;
  bootstrapEnabled: boolean;
  supportsManual: boolean;
  supportsFullSync: boolean;
  requiresTradeDate: boolean;
  schedule: TushareSyncSchedule | null;
};

/**
 * 手动同步触发响应（202 Accepted）
 * 实际同步结果通过 WebSocket 事件 tushare_sync_completed / tushare_sync_failed 返回
 */
export type ManualSyncAccepted = {
  message?: string;
  runId: string;
  status: 'QUEUED';
};

export type SyncRuntimeTask = {
  task: string;
  label: string;
  category: string;
  completedItems: number;
  totalItems: number;
  percentage: number;
  currentKey?: string;
  elapsedMs: number;
  estimatedRemainingMs?: number;
};

export type SyncRuntimeSnapshot = {
  status: 'IDLE' | 'QUEUED' | 'RUNNING' | 'STALE' | 'UNKNOWN';
  runId: string | null;
  sequence: number;
  trigger: string | null;
  mode: TushareSyncMode | null;
  startedAt: string | null;
  updatedAt: string | null;
  heartbeatExpiresAt: string | null;
  completedTasks: number;
  totalTasks: number;
  percentage: number;
  elapsedMs: number;
  estimatedRemainingMs: number | null;
  activeTasks: SyncRuntimeTask[];
  queue: { position: number; total: number };
};

export type OperationsFreshnessStatus =
  | 'READY'
  | 'SYNCING'
  | 'WAITING'
  | 'DEGRADED'
  | 'LATE'
  | 'FAILED'
  | 'BLOCKED'
  | 'EMPTY'
  | 'UNKNOWN';

export type OperationsFreshnessItem = {
  dataset: string;
  displayName: string;
  sourceTask: string;
  sourceModels: string[];
  frequency: 'DAILY' | 'QUARTERLY';
  criticality: 'CORE' | 'IMPORTANT' | 'NORMAL';
  expectedTradeDate: string | null;
  dataThrough: string | null;
  lagTradingDays: number | null;
  status: OperationsFreshnessStatus;
  reason: string;
  schedule: string | null;
  slaDueAt: string | null;
  lastSuccessfulAt: string | null;
  lastAttemptAt: string | null;
  syncStatus: string;
  qualityStatus: string;
  recommendedTool: string | null;
};

export type DataOperationsOverview = {
  generatedAt: string;
  expectedTradeDate: string | null;
  overallStatus: 'HEALTHY' | 'DEGRADED' | 'UNHEALTHY';
  coreReadiness: { ready: number; total: number; percentage: number };
  runtime: SyncRuntimeSnapshot;
  attention: Array<{
    type: string;
    severity: 'HIGH' | 'MEDIUM';
    title: string;
    detail: string;
    displayName?: string;
    statusLabel?: string;
    lagTradingDays?: number | null;
    task: string;
    dataset: string;
  }>;
  freshness: OperationsFreshnessItem[];
  quality: { pass: number; warn: number; fail: number; unknown: number };
  retryQueue: { pending: number; retrying: number; exhausted: number };
  recentRun: {
    task: string;
    status: string;
    startedAt: string;
    finishedAt: string | null;
    message: string | null;
  } | null;
};

// ── 缓存统计 ──

export type CacheNamespaceMetrics = {
  namespace: string;
  keyCount: number;
  hits: number;
  misses: number;
  writes: number;
  invalidations: number;
  hitRate: number | null;
  lastHitAt: string | null;
  lastMissAt: string | null;
  lastWriteAt: string | null;
  lastInvalidatedAt: string | null;
  estimatedBytes?: number | null;
  lastClearedAt?: string | null;
};

export type CacheMetricsData = {
  generatedAt: string;
  namespaces: CacheNamespaceMetrics[];
};

// ── 同步日志 ──

export type SyncLogItem = {
  id: number;
  task: string;
  status: TushareSyncStatus;
  tradeDate: string | null;
  message: string | null;
  payload: Record<string, unknown> | null;
  startedAt: string;
  finishedAt: string | null;
  durationMs?: number | null;
};

export type SyncLogQuery = {
  task?: string;
  status?: TushareSyncStatus;
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
};

export type PaginatedResult<T> = {
  total: number;
  page: number;
  pageSize: number;
  items: T[];
};

export type SyncLogSummaryItem = {
  task: string;
  lastSyncAt: string | null;
  lastStatus: string | null;
  latestTradeDate?: string | null;
  lastRowCount: number | null;
  consecutiveFailures: number;
  p50DurationMs?: number | null;
  p95DurationMs?: number | null;
};

export const TUSHARE_SYNC_LOG_MAX_PAGE_SIZE = 100;

// ── v2 后端增强能力（前端先预埋类型，按钮按 feature flag 渐进启用） ──

export type DataFreshnessStatus =
  | 'fresh'
  | 'acceptable'
  | 'stale'
  | 'critical'
  | 'holiday_skipped'
  | 'unknown';

export type DataFreshnessItem = {
  category: TushareSyncCategory;
  latestTradeDate: string | null;
  latestIngestedAt: string | null;
  lagDays: number | null;
  status: DataFreshnessStatus;
  reason: string | null;
  dataSets?: Array<{
    dataSet: string;
    latestTradeDate: string | null;
    latestIngestedAt: string | null;
    lagDays: number | null;
    status: DataFreshnessStatus;
    missingDates: string[];
  }>;
};

export type DataFreshnessResponse = {
  generatedAt: string;
  categories: DataFreshnessItem[];
};

export type ClearCacheResponse = {
  message: string;
  namespace: string | null;
  clearedKeys: number;
  clearedAt: string;
};

export type RetryQueueItemsResponse = {
  message: string;
  count: number;
  ids: number[];
};

export type CancelSyncResponse = {
  message: string;
  jobId: string;
  cancelled: boolean;
};

export type SyncPerformanceResponse = {
  generatedAt: string;
  items: Array<{
    task: string;
    runs: number;
    minDurationMs: number | null;
    p50DurationMs: number | null;
    p95DurationMs: number | null;
    maxDurationMs: number | null;
    lastDurationMs: number | null;
    baselineStatus: 'normal' | 'slow' | 'critical' | 'unknown';
  }>;
};

// ── 数据质量 ──

export type ManualCrossCheck = {
  dataSet: string;
  checkType: string;
  status: 'pass' | 'warn' | 'fail';
  message: string;
  details?: Record<string, unknown>;
};

export type QualityJob = {
  id: string;
  status: 'PENDING' | 'RUNNING' | 'RETRY' | 'COMPLETED' | 'DEAD';
  lastError: string | null;
  completedAt: string | null;
};

export type DataQualityCheckItem = {
  id: number;
  checkDate: string;
  dataSet: string;
  checkType: 'completeness' | 'timeliness' | 'cross-table' | string;
  status: string;
  message: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
};

/** Phase 4: 质量检查聚合摘要 */
export type QualityCheckSummary = {
  runId?: string | null;
  lastCheckAt?: string | null;
  totalChecks?: number;
  checkedAt?: string;
  totalDataSets: number;
  counts: { pass: number; warn: number; fail: number };
  failures: Array<{ dataSet: string; checkType: string; message: string }>;
  crossTableCounts: { pass: number; warn: number; fail: number };
  autoRepairTriggered?: boolean;
  repairTaskCount?: number;
};

/** Phase 4: 自动补数摘要 */
export type RepairSummary = {
  totalChecked: number;
  repairTasks: number;
  executed: number;
  tasks: Array<{
    dataSet: string;
    repairType: 'resync-dates' | 'resync-dataset' | 'no-action';
    missingDates?: string[];
    sourceReport: {
      dataSet: string;
      checkType: string;
      status: string;
      message: string | null;
    };
  }>;
};

/** Phase 4: 补数队列状态 */
export type RepairQueueStatus = {
  pending: number;
  retrying: number;
  succeeded: number;
  exhausted: number;
};

/** Phase 4: 数据质量健康状态 */
export type QualityHealthStatus = {
  status: 'healthy' | 'degraded' | 'unhealthy';
  stale?: boolean;
  lastCheckAt: string | null;
  failCount: number;
  exhaustedRepairs: number;
};

export type DataGapsResult = {
  dataSet: string;
  gaps: string[];
  total: number;
};

// ── 校验异常日志 ──

export type ValidationLogItem = {
  id: number;
  task: string;
  tradeDate: string;
  tsCode: string | null;
  ruleName: string;
  severity: string;
  message: string;
  rawData: Record<string, unknown> | null;
  createdAt: string;
};

// ── 重试队列 ──

export type RetryQueueItem = {
  id: number;
  task: string;
  failedKey: string | null;
  errorMessage: string;
  retryCount: number;
  maxRetries: number;
  nextRetryAt: string;
  status: TushareSyncRetryStatus;
  createdAt: string;
  updatedAt: string;
};

// ----------------------------------------------------------------------
// API 封装
// ----------------------------------------------------------------------

/** 单个数据表的同步记录（后端实际返回格式） */
export type SyncTableItem = {
  tableName: string;
  displayName: string;
  category: string;
  rowCount: number;
  minDate: string | null;
  maxDate: string | null;
  distinctDates: number | null;
  missingDays: number | null;
  lastSyncAt: string | null;
  lastStatus: TushareSyncStatus | null;
  consecutiveFailures: number;
};

/** 分类数据组（后端实际返回格式） */
export type SyncCategoryGroup = {
  name: string;
  rowCount: number;
  items: SyncTableItem[];
};

/** 同步状态总览（后端实际返回格式） */
export type SyncStatusOverview = {
  generatedAt: string;
  totalRows: number;
  totalMissingDays: number;
  categories: SyncCategoryGroup[];
};

// ----------------------------------------------------------------------

function normalizeSyncLogQuery(query: SyncLogQuery): SyncLogQuery {
  if (query.pageSize === undefined) return query;

  return {
    ...query,
    pageSize: Math.min(query.pageSize, TUSHARE_SYNC_LOG_MAX_PAGE_SIZE),
  };
}

type OperationsOverviewRequest = {
  authKey: string;
  request: Promise<DataOperationsOverview>;
};

let operationsOverviewInFlight: OperationsOverviewRequest | null = null;

function authRequestKey(): string {
  return `${tokenStorage.getSessionEpoch()}:${tokenStorage.getEpoch()}`;
}

function assertAuthRequestCurrent(authKey: string): void {
  if (authRequestKey() === authKey) return;
  const error = new Error('认证会话已切换，请求结果已丢弃');
  error.name = 'AbortError';
  throw error;
}

function getOperationsOverview(): Promise<DataOperationsOverview> {
  const authKey = authRequestKey();
  if (operationsOverviewInFlight?.authKey === authKey) return operationsOverviewInFlight.request;

  const request = apiClient
    .post<DataOperationsOverview>('/api/tushare/admin/operations-overview', {})
    .then(
      (result) => {
        assertAuthRequestCurrent(authKey);
        return result;
      },
      (error: unknown) => {
        assertAuthRequestCurrent(authKey);
        throw error;
      }
    )
    .finally(() => {
      if (operationsOverviewInFlight?.request === request) operationsOverviewInFlight = null;
    });
  operationsOverviewInFlight = { authKey, request };
  return request;
}

export const tushareSyncApi = {
  /** 数据运维决策概览 */
  getOperationsOverview,

  /** 可恢复的同步运行态 */
  getSyncRuntimeStatus: (): Promise<SyncRuntimeSnapshot> =>
    apiClient.post<SyncRuntimeSnapshot>('/api/tushare/admin/sync/runtime-status', {}),

  /** 获取所有可用的同步任务计划（仅超级管理员） */
  getPlans: (): Promise<TushareSyncPlan[]> =>
    apiClient.post<TushareSyncPlan[]>('/api/tushare/admin/plans'),

  /**
   * 手动触发同步（异步，202 Accepted 立即返回，结果通过 WebSocket 推送）
   * @param mode      增量(incremental) 或 全量(full)
   * @param tasks     指定任务列表；不传则执行所有支持手动同步的任务
   */
  manualSync: (mode: TushareSyncMode, tasks?: string[]): Promise<ManualSyncAccepted> =>
    apiClient.post<ManualSyncAccepted>('/api/tushare/admin/sync', { mode, tasks }),

  // ── 缓存统计 ──

  /** 获取缓存命中率与键统计 */
  getCacheStats: (): Promise<CacheMetricsData> =>
    apiClient.post<CacheMetricsData>('/api/tushare/admin/cache/stats'),

  // ── 数据质量 ──

  /** 手动触发数据质量检查（异步，202 Accepted） */
  triggerQualityCheck: (): Promise<{ jobId: string }> =>
    apiClient.post<{ jobId: string }>('/api/tushare/admin/quality/check'),

  getQualityJob: (jobId: string) =>
    apiClient.post<QualityJob>('/api/tushare/admin/post-sync/job-detail', { jobId }),

  /** 查询最近 N 天数据质量检查结果 */
  getQualityReport: (days?: number, signal?: AbortSignal): Promise<DataQualityCheckItem[]> =>
    apiClient.post<DataQualityCheckItem[]>('/api/tushare/admin/quality/report', { days }, signal),

  /** 查询指定数据集的缺失日期 */
  getDataGaps: (dataSet: string): Promise<DataGapsResult> =>
    apiClient.post<DataGapsResult>('/api/tushare/admin/quality/gaps', { dataSet }),

  /** 查询数据校验异常日志 */
  getValidationLogs: (task?: string, limit?: number): Promise<ValidationLogItem[]> =>
    apiClient.post<ValidationLogItem[]>('/api/tushare/admin/validation-logs', { task, limit }),

  // ── Phase 3 / Phase 4 数据质量增强 ──

  /** Phase 3: 手动触发跨表对账 */
  runCrossTableCheck: (mode: 'recent' | 'full' = 'recent'): Promise<ManualCrossCheck[]> =>
    apiClient.post<ManualCrossCheck[]>('/api/tushare/admin/quality/cross-check', { mode }),

  /** Phase 4: 查询最近一轮质量检查摘要 */
  getQualitySummary: (): Promise<QualityCheckSummary> =>
    apiClient.post<QualityCheckSummary>('/api/tushare/admin/quality/summary', {}),

  /** Phase 4: 手动触发自动补数 */
  triggerAutoRepair: (): Promise<RepairSummary> =>
    apiClient.post<RepairSummary>('/api/tushare/admin/quality/repair', {}),

  /** Phase 4: 查询补数任务队列状态 */
  getRepairQueueStatus: (): Promise<RepairQueueStatus> =>
    apiClient.post<RepairQueueStatus>('/api/tushare/admin/quality/repair-status', {}),

  /** Phase 4: 查询数据质量健康状态 */
  getQualityHealth: (): Promise<QualityHealthStatus> =>
    apiClient.post<QualityHealthStatus>('/api/tushare/admin/quality/health', {}),

  // ── 同步日志 ──

  /** 分页查询同步日志 */
  getSyncLogs: (query: SyncLogQuery, signal?: AbortSignal): Promise<PaginatedResult<SyncLogItem>> =>
    apiClient.post<PaginatedResult<SyncLogItem>>(
      '/api/tushare/admin/sync-logs',
      normalizeSyncLogQuery(query),
      signal
    ),

  /** 各任务最后同步状态汇总 */
  getSyncLogsSummary: (signal?: AbortSignal): Promise<SyncLogSummaryItem[]> =>
    apiClient.post<SyncLogSummaryItem[]>('/api/tushare/admin/sync-logs/summary', undefined, signal),

  // ── 重试队列 ──

  /** 分页查询失败重试队列 */
  getRetryQueue: (
    status?: TushareSyncRetryStatus,
    page?: number,
    pageSize?: number,
    task?: string,
    signal?: AbortSignal
  ): Promise<PaginatedResult<RetryQueueItem>> =>
    apiClient.post<PaginatedResult<RetryQueueItem>>(
      '/api/tushare/admin/retry-queue',
      {
        status,
        page,
        pageSize,
        task,
      },
      signal
    ),

  /** 重置耗尽重试记录为 PENDING */
  resetRetryQueue: (task?: string): Promise<{ message: string; count: number }> =>
    apiClient.post<{ message: string; count: number }>('/api/tushare/admin/retry-queue/reset', {
      task,
    }),

  /** 同步状态总览（运维监控） */
  getSyncStatusOverview: (refresh = false): Promise<SyncStatusOverview> =>
    apiClient.post<SyncStatusOverview>(
      '/api/tushare/admin/sync-status-overview',
      refresh ? { refresh: true } : {}
    ),
};
