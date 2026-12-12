import { apiClient, tokenStorage } from './client';

// ── Types ─────────────────────────────────────────────────────────────────────

export type EventType =
  | 'FORECAST'
  | 'DIVIDEND_EX'
  | 'HOLDER_INCREASE'
  | 'HOLDER_DECREASE'
  | 'SHARE_FLOAT'
  | 'REPURCHASE'
  | 'AUDIT_QUALIFIED'
  | 'DISCLOSURE';

export type EventTypeItem = {
  type: EventType;
  label: string;
  description: string;
};

export type EventsQueryParams = {
  eventType: EventType;
  tsCode?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
};

export type EventsQueryResult = {
  total: number;
  items: Record<string, unknown>[];
};

export type EventAnalyzeParams = {
  eventType: EventType;
  tsCode?: string;
  startDate?: string;
  endDate?: string;
  preDays?: number;
  postDays?: number;
  benchmarkCode?: string;
};

export type EventSample = {
  tsCode: string;
  name: string | null;
  eventDate: string;
  car: number;
  arSeries: number[];
};

export type SignificantSegment = {
  from: number;
  to: number;
  direction: 'pos' | 'neg';
};

export type EventAnalyzeResult = {
  eventType: string;
  eventLabel: string;
  sampleCount: number;
  candidateSampleCount?: number;
  truncated?: boolean;
  excludedSampleCount?: number;
  degreesOfFreedom?: number;
  window: string;
  benchmark: string;
  aarSeries: number[];
  caarSeries: number[];
  /** AAR 同期标准差序列，用于 ±2σ 阴影；可为空 */
  aarStdSeries?: number[];
  /** 显著区段（p<0.05） */
  significantSegments?: SignificantSegment[];
  caar: number;
  tStatistic: number;
  pValue: number;
  /** 仅展示服务端提供的全样本显著占比。排名前后的样本不足以推算此值。 */
  significantSampleRatio?: number | null;
  topSamples: EventSample[];
  bottomSamples: EventSample[];
};

export type SegmentGroupBy = 'industry' | 'marketCapBucket' | 'stFlag';

export type AnalyzeBySegmentParams = EventAnalyzeParams & {
  groupBy: SegmentGroupBy;
};

export type SegmentItem = {
  key: string;
  label: string;
  sampleCount: number;
  caar: number;
  tStatistic: number;
  pValue: number;
};

export type AnalyzeBySegmentResult = {
  groupBy: SegmentGroupBy;
  segments: SegmentItem[];
};

export type EventCalendarParams = {
  startDate: string;
  endDate: string;
  eventTypes?: EventType[];
};

export type EventCalendarCell = {
  date: string;
  eventType: EventType;
  count: number;
  significantCount: number;
};

export type EventCalendarResult = {
  cells: EventCalendarCell[];
};

export type EventSchemaField = {
  name: string;
  label: string;
  type: 'number' | 'date' | 'enum' | 'string';
  operators?: string[];
  unit?: string;
  enumValues?: Array<{ value: string; label: string }>;
  hint?: string;
};

export type EventSchemaResult = {
  eventType: EventType;
  fields: EventSchemaField[];
};

export type SignalType = 'BUY' | 'SELL' | 'WATCH';
export type SignalRuleStatus = 'ACTIVE' | 'PAUSED' | 'DELETED';

export type SignalRule = {
  id: number;
  userId: number;
  name: string;
  description: string | null;
  eventType: string;
  conditions: Record<string, unknown>;
  signalType: SignalType;
  status: SignalRuleStatus;
  createdAt: string;
  updatedAt: string;
};

export type SignalRuleStats = {
  hitCount30d: number;
  hitRate: number;
  avgCar: number;
  lastTriggered: string | null;
};

export type CreateSignalRuleParams = {
  name: string;
  description?: string;
  eventType: EventType;
  conditions?: Record<string, unknown>;
  signalType?: SignalType;
};

export type UpdateSignalRuleParams = {
  name?: string;
  description?: string;
  conditions?: Record<string, unknown>;
  signalType?: SignalType;
  status?: 'ACTIVE' | 'PAUSED';
};

export type SignalRuleListResult = {
  items: SignalRule[];
  total: number;
  page: number;
  pageSize: number;
};

export type SignalScanResult = {
  signalsGenerated: number;
};

export type SignalRulePreviewParams = {
  eventType: EventType;
  conditions: Record<string, unknown>;
  startDate?: string;
  endDate?: string;
  pageSize?: number;
};

export type SignalRulePreviewResult = {
  matchCount: number;
  sampledCount?: number;
  total?: number;
  distribution: Record<string, number>;
  samples: Array<{ tsCode: string; name: string | null; eventDate: string }>;
};

export type SignalRuleBacktestParams = {
  startDate: string;
  endDate: string;
};

export type SignalRuleBacktestResult = {
  totalHits: number;
  winRate: number;
  avgWin: number;
  avgLoss: number;
  profitFactor: number;
  carStats: { mean: number; median: number; std: number; p95: number };
};

export type ScanJobStatus = 'QUEUED' | 'RUNNING' | 'DELAYED' | 'COMPLETED' | 'FAILED' | 'UNKNOWN';

export type ScanJobReceipt = {
  jobId: string;
  status: 'QUEUED';
  tradeDate: string;
};

export type ScanJobResult = {
  jobId: string;
  status: ScanJobStatus;
  state: string;
  tradeDate: string;
  progress: number;
  result: { tradeDate: string; signalsGenerated: number; completedAt: string } | null;
  failedReason: string | null;
  createdAt: string | null;
  processedAt: string | null;
  finishedAt: string | null;
};

export type SignalHistoryParams = {
  page?: number;
  pageSize?: number;
  tsCode?: string;
  ruleId?: number;
  signalType?: SignalType;
  startDate?: string;
  endDate?: string;
};

export type SignalHistoryItem = {
  id: number;
  ruleId: number;
  tsCode: string;
  stockName: string | null;
  eventDate: string;
  signalType: SignalType;
  eventDetail: Record<string, unknown>;
  triggeredAt: string;
  rule: {
    name: string;
    eventType: string;
  };
};

export type SignalHistoryResult = {
  items: SignalHistoryItem[];
  total: number;
  page: number;
  pageSize: number;
};

export type AnalysisPlan = {
  id: number;
  name: string;
  description: string | null;
  params: EventAnalyzeParams;
  ownerId: number;
  ownerName: string;
  createdAt: string;
  updatedAt: string;
};

export type CreateAnalysisPlanParams = {
  name: string;
  description?: string;
  params: EventAnalyzeParams;
};

export type AnalysisPlanListResult = {
  items: AnalysisPlan[];
  total: number;
};

// ── API Functions ─────────────────────────────────────────────────────────────

const eventCalendarInFlight = new Map<string, Promise<EventCalendarResult>>();

function eventCalendarRequestKey(params: EventCalendarParams): string {
  return `${tokenStorage.getSessionEpoch()}:${tokenStorage.getEpoch()}:${params.startDate}:${params.endDate}:${(params.eventTypes ?? []).join(',')}`;
}

function assertCalendarRequestCurrent(sessionEpoch: number, tokenEpoch: number): void {
  if (tokenStorage.getSessionEpoch() === sessionEpoch && tokenStorage.getEpoch() === tokenEpoch) {
    return;
  }
  const error = new Error('认证会话已切换，请求结果已丢弃');
  error.name = 'AbortError';
  throw error;
}

export function getEventTypes() {
  return apiClient.post<EventTypeItem[]>('/api/event-study/event-types/list', {});
}

export function getEventSchema(eventType: EventType) {
  return apiClient.post<EventSchemaResult>('/api/event-study/event-schemas/get', { eventType });
}

export function getEventCalendar(params: EventCalendarParams) {
  const sessionEpoch = tokenStorage.getSessionEpoch();
  const tokenEpoch = tokenStorage.getEpoch();
  const requestKey = eventCalendarRequestKey(params);
  const existing = eventCalendarInFlight.get(requestKey);
  if (existing) return existing;

  const request = apiClient
    .post<EventCalendarResult>('/api/event-study/events/calendar', params)
    .then(
      (result) => {
        assertCalendarRequestCurrent(sessionEpoch, tokenEpoch);
        return result;
      },
      (error: unknown) => {
        assertCalendarRequestCurrent(sessionEpoch, tokenEpoch);
        throw error;
      }
    )
    .finally(() => {
      if (eventCalendarInFlight.get(requestKey) === request) {
        eventCalendarInFlight.delete(requestKey);
      }
    });
  eventCalendarInFlight.set(requestKey, request);
  return request;
}

export function queryEvents(params: EventsQueryParams, signal?: AbortSignal) {
  return apiClient.post<EventsQueryResult>('/api/event-study/events', params, signal);
}

export function analyzeEvent(params: EventAnalyzeParams, signal?: AbortSignal) {
  return apiClient.post<EventAnalyzeResult>('/api/event-study/analyze', params, signal);
}

export function createSignalRule(params: CreateSignalRuleParams) {
  return apiClient.post<SignalRule>('/api/event-study/signal-rules', params);
}

export function listSignalRules(
  params: { page?: number; pageSize?: number },
  signal?: AbortSignal
) {
  return apiClient.post<SignalRuleListResult>('/api/event-study/signal-rules/list', params, signal);
}

export function updateSignalRule(id: number, params: UpdateSignalRuleParams) {
  return apiClient.post<SignalRule>('/api/event-study/signal-rules/update', { id, ...params });
}

export function deleteSignalRule(id: number) {
  return apiClient.post<SignalRule>('/api/event-study/signal-rules/delete', { id });
}

const previewDateField: Partial<Record<EventType, string>> = {
  DIVIDEND_EX: 'exDate',
  SHARE_FLOAT: 'floatDate',
  DISCLOSURE: 'actualDate',
};

export async function previewSignalRule(
  params: SignalRulePreviewParams
): Promise<SignalRulePreviewResult> {
  type PreviewResponse = Omit<SignalRulePreviewResult, 'samples'> & {
    samples: Array<Record<string, unknown>>;
  };
  const result = await apiClient.post<PreviewResponse>(
    '/api/event-study/signal-rules/preview',
    params
  );
  const dateField = previewDateField[params.eventType] ?? 'annDate';
  return {
    ...result,
    samples: result.samples.map((sample) => ({
      tsCode: String(sample.tsCode ?? ''),
      name: typeof sample.name === 'string' ? sample.name : null,
      eventDate: String(sample.eventDate ?? sample[dateField] ?? '')
        .slice(0, 10)
        .replace(/-/g, ''),
    })),
  };
}

export function scanSignals(params?: { tradeDate?: string }) {
  return apiClient.post<SignalScanResult>('/api/event-study/signal-rules/scan', params ?? {});
}

export function scanSignalsAsync(params?: { tradeDate?: string }) {
  return apiClient.post<ScanJobReceipt>('/api/event-study/signal-rules/scan/async', params ?? {});
}

export function getScanJob(jobId: string, signal?: AbortSignal) {
  return apiClient.post<ScanJobResult>(
    '/api/event-study/signal-rules/scan/jobs/get',
    {
      jobId,
    },
    signal
  );
}

export function querySignals(params: SignalHistoryParams, signal?: AbortSignal) {
  return apiClient.post<SignalHistoryResult>('/api/event-study/signals', params, signal);
}
