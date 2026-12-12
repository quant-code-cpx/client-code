/**
 * Rich mock data for event-study v2 endpoints.
 * Built lazily from a deterministic seed so the demo experience feels alive.
 */
import type {
  EventType,
  AnalysisPlan,
  ScanJobResult,
  ScanJobReceipt,
  SignalRuleStats,
  EventSchemaField,
  EventSchemaResult,
  EventAnalyzeResult,
  EventCalendarResult,
  AnalyzeBySegmentResult,
  AnalysisPlanListResult,
  SignalRulePreviewResult,
  SignalRuleBacktestResult,
} from 'src/api/event-study';

// ── deterministic pseudo-random helpers ─────────────────────────────────────

/* eslint-disable no-bitwise */
function mulberry(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = t;
    r = Math.imul(r ^ (r >>> 15), r | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
/* eslint-enable no-bitwise */

function pad(n: number) {
  return n < 10 ? `0${n}` : String(n);
}

function shiftDate(base: Date, days: number) {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
}

const MOCK_EVENT_TYPES: EventType[] = [
  'FORECAST',
  'DIVIDEND_EX',
  'HOLDER_INCREASE',
  'HOLDER_DECREASE',
  'SHARE_FLOAT',
  'REPURCHASE',
  'AUDIT_QUALIFIED',
  'DISCLOSURE',
];

const MOCK_INDUSTRIES = ['半导体', '银行', '医药生物', '电力设备', '食品饮料', '机械'];
const MOCK_STOCKS = [
  { tsCode: '600519.SH', name: '贵州茅台' },
  { tsCode: '000858.SZ', name: '五粮液' },
  { tsCode: '601318.SH', name: '中国平安' },
  { tsCode: '300750.SZ', name: '宁德时代' },
  { tsCode: '600036.SH', name: '招商银行' },
  { tsCode: '002594.SZ', name: '比亚迪' },
  { tsCode: '300059.SZ', name: '东方财富' },
  { tsCode: '601012.SH', name: '隆基绿能' },
  { tsCode: '600276.SH', name: '恒瑞医药' },
  { tsCode: '000333.SZ', name: '美的集团' },
];

// ── event schemas ───────────────────────────────────────────────────────────

function field(name: string, label: string, type: EventSchemaField['type']): EventSchemaField {
  const operators =
    type === 'date'
      ? ['gte', 'lte']
      : type === 'number'
        ? ['gte', 'lte', 'gt', 'lt']
        : ['eq', 'in'];
  return { name, label, type, operators };
}

const announcement = field('annDate', '公告日期', 'date');
const holderFields = [
  announcement,
  field('changeVol', '变动数量', 'number'),
  field('changeRatio', '变动比例(%)', 'number'),
];

const SCHEMAS: Record<EventType, EventSchemaField[]> = {
  FORECAST: [
    announcement,
    field('type', '预告类型', 'string'),
    field('pChangeMin', '净利润变动下限(%)', 'number'),
    field('pChangeMax', '净利润变动上限(%)', 'number'),
  ],
  HOLDER_INCREASE: holderFields,
  HOLDER_DECREASE: holderFields,
  DIVIDEND_EX: [
    field('exDate', '除权除息日', 'date'),
    field('stkDiv', '送转股比例', 'number'),
    field('cashDivTax', '税前现金分红', 'number'),
  ],
  SHARE_FLOAT: [
    field('floatDate', '解禁日期', 'date'),
    field('floatRatio', '解禁比例(%)', 'number'),
  ],
  REPURCHASE: [announcement, field('amount', '回购金额', 'number')],
  AUDIT_QUALIFIED: [announcement, field('auditResult', '审计意见', 'string')],
  DISCLOSURE: [field('actualDate', '实际披露日', 'date'), field('period', '报告期', 'string')],
};

export function getMockEventSchema(eventType: EventType): EventSchemaResult {
  return { eventType, fields: SCHEMAS[eventType] ?? [] };
}

// ── event calendar ──────────────────────────────────────────────────────────

export function getMockCalendar(): EventCalendarResult {
  const rand = mulberry(20260430);
  const today = new Date();
  const cells: EventCalendarResult['cells'] = [];
  for (let i = 0; i < 30; i += 1) {
    const date = shiftDate(today, i);
    MOCK_EVENT_TYPES.forEach((eventType) => {
      const count = Math.floor(rand() * 8);
      cells.push({
        date,
        eventType,
        count,
        significantCount: count > 0 ? Math.floor(rand() * Math.max(1, count - 1)) : 0,
      });
    });
  }
  return { cells };
}

// ── analyze result ──────────────────────────────────────────────────────────

export function getMockAnalyze(
  eventType: EventType,
  preDays = 10,
  postDays = 30
): EventAnalyzeResult {
  const rand = mulberry(eventType.length * 31 + preDays + postDays);
  const len = preDays + postDays + 1;
  const aar: number[] = [];
  const aarStd: number[] = [];
  let caar = 0;
  const caarSeries: number[] = [];
  for (let i = 0; i < len; i += 1) {
    const offset = i - preDays;
    const drift = offset >= 0 ? 0.06 + (rand() - 0.4) * 0.4 : (rand() - 0.5) * 0.35;
    aar.push(Number(drift.toFixed(6)));
    aarStd.push(Number((0.8 + rand() * 0.5).toFixed(6)));
    caar += drift;
    caarSeries.push(Number(caar.toFixed(6)));
  }
  const significantSegments =
    eventType === 'FORECAST'
      ? [{ from: 0, to: Math.min(postDays, 5), direction: 'pos' as const }]
      : eventType === 'HOLDER_DECREASE'
        ? [{ from: 0, to: Math.min(postDays, 8), direction: 'neg' as const }]
        : [];

  const today = new Date();
  const sample = (delta: number, idx: number) => {
    const stock = MOCK_STOCKS[idx % MOCK_STOCKS.length];
    return {
      tsCode: stock.tsCode,
      name: stock.name,
      eventDate: shiftDate(today, -10 - idx * 3),
      car: Number((delta + (rand() - 0.5)).toFixed(6)),
      arSeries: Array.from({ length: len }, (_, k) => Number(((rand() - 0.45) * 1.2).toFixed(6))),
    };
  };

  return {
    eventType,
    eventLabel: eventType,
    sampleCount: 213,
    window: `[-${preDays}, +${postDays}]`,
    benchmark: '沪深300',
    aarSeries: aar,
    caarSeries,
    aarStdSeries: aarStd,
    significantSegments,
    caar: Number(caar.toFixed(6)),
    tStatistic: Number((caar / (Math.max(...aarStd) / Math.sqrt(213))).toFixed(3)),
    pValue: significantSegments.length > 0 ? 0.001 : 0.182,
    significantSampleRatio: 0.182,
    topSamples: Array.from({ length: 8 }, (_, i) => sample(6, i)),
    bottomSamples: Array.from({ length: 8 }, (_, i) => sample(-5, i + 10)),
  };
}

// ── analyze by segment ──────────────────────────────────────────────────────

export function getMockSegment(
  groupBy: 'industry' | 'marketCapBucket' | 'stFlag'
): AnalyzeBySegmentResult {
  const rand = mulberry(groupBy.length * 71);
  if (groupBy === 'industry') {
    return {
      groupBy,
      segments: MOCK_INDUSTRIES.map((label) => ({
        key: label,
        label,
        sampleCount: 8 + Math.floor(rand() * 60),
        caar: Number(((rand() - 0.4) * 0.05).toFixed(6)),
        tStatistic: Number(((rand() - 0.3) * 4).toFixed(3)),
        pValue: Number(rand().toFixed(4)),
      })),
    };
  }
  if (groupBy === 'marketCapBucket') {
    const buckets = [
      { key: 'small', label: '小盘' },
      { key: 'mid', label: '中盘' },
      { key: 'large', label: '大盘' },
    ];
    return {
      groupBy,
      segments: buckets.map((b) => ({
        key: b.key,
        label: b.label,
        sampleCount: 30 + Math.floor(rand() * 80),
        caar: Number(((rand() - 0.4) * 0.04).toFixed(6)),
        tStatistic: Number(((rand() - 0.3) * 3).toFixed(3)),
        pValue: Number(rand().toFixed(4)),
      })),
    };
  }
  return {
    groupBy,
    segments: [
      {
        key: 'normal',
        label: '正常',
        sampleCount: 198,
        caar: 0.018,
        tStatistic: 3.21,
        pValue: 0.001,
      },
      {
        key: 'st',
        label: 'ST 股',
        sampleCount: 15,
        caar: -0.012,
        tStatistic: -1.62,
        pValue: 0.11,
      },
    ],
  };
}

// ── signal rule stats / preview / backtest / scan job ───────────────────────

export function getMockRuleStats(id: number): SignalRuleStats {
  const rand = mulberry(id * 17 + 3);
  return {
    hitCount30d: Math.floor(rand() * 30),
    hitRate: Number((rand() * 0.5 + 0.2).toFixed(3)),
    avgCar: Number(((rand() - 0.4) * 0.05).toFixed(6)),
    lastTriggered: shiftDate(new Date(), -Math.floor(rand() * 7)),
  };
}

export function getMockPreview(): SignalRulePreviewResult {
  const rand = mulberry(2026);
  return {
    total: 300,
    sampledCount: 200,
    matchCount: 17,
    distribution: { FORECAST: 17 },
    samples: Array.from({ length: 10 }, (_, i) => {
      const stock = MOCK_STOCKS[i % MOCK_STOCKS.length];
      return {
        tsCode: stock.tsCode,
        name: stock.name,
        eventDate: shiftDate(new Date(), -Math.floor(rand() * 30)),
      };
    }),
  };
}

export function getMockBacktest(): SignalRuleBacktestResult {
  return {
    totalHits: 142,
    winRate: 0.586,
    avgWin: 0.041,
    avgLoss: -0.028,
    profitFactor: 1.78,
    carStats: { mean: 0.0156, median: 0.0098, std: 0.0432, p95: 0.092 },
  };
}

const scanJobs = new Map<string, { startedAt: number; tradeDate: string }>();

export function startMockScanJob(tradeDate = shiftDate(new Date(), 0)): ScanJobReceipt {
  const jobId = 'scan-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
  scanJobs.set(jobId, { startedAt: Date.now(), tradeDate });
  return { jobId, status: 'QUEUED', tradeDate };
}

export function getMockScanJob(jobId: string): ScanJobResult | null {
  const job = scanJobs.get(jobId);
  if (!job) return null;
  const elapsed = Date.now() - job.startedAt;
  const startedAt = new Date(job.startedAt).toISOString();
  const finishedAt = new Date(job.startedAt + 4000).toISOString();
  const done = elapsed >= 4000;
  return {
    jobId,
    status: done ? 'COMPLETED' : 'RUNNING',
    state: done ? 'completed' : 'active',
    tradeDate: job.tradeDate,
    progress: done ? 100 : 10,
    result: done
      ? { tradeDate: job.tradeDate, signalsGenerated: 7, completedAt: finishedAt }
      : null,
    failedReason: null,
    createdAt: startedAt,
    processedAt: startedAt,
    finishedAt: done ? finishedAt : null,
  };
}

// ── analysis plans (in-memory) ──────────────────────────────────────────────

let planSeq = 1;
const planStore: AnalysisPlan[] = [
  {
    id: planSeq++,
    name: '业绩预告 · 半导体 · 默认',
    description: '聚焦半导体行业，pre10/post30，沪深300 基准',
    params: {
      eventType: 'FORECAST',
      preDays: 10,
      postDays: 30,
      benchmarkCode: '000300.SH',
    },
    ownerId: 1,
    ownerName: 'Demo Admin',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

export function listMockAnalysisPlans(): AnalysisPlanListResult {
  return { items: planStore.slice(), total: planStore.length };
}

export function createMockAnalysisPlan(
  name: string,
  description: string | undefined,
  params: AnalysisPlan['params']
): AnalysisPlan {
  const now = new Date().toISOString();
  const plan: AnalysisPlan = {
    id: planSeq++,
    name,
    description: description ?? null,
    params,
    ownerId: 1,
    ownerName: 'Demo Admin',
    createdAt: now,
    updatedAt: now,
  };
  planStore.unshift(plan);
  return plan;
}

export function deleteMockAnalysisPlan(id: number) {
  const idx = planStore.findIndex((p) => p.id === id);
  if (idx >= 0) planStore.splice(idx, 1);
  return { success: true };
}

// ── events query (richer items so the table renders something) ──────────────

export function getMockEvents(
  eventType: EventType,
  page: number,
  pageSize: number,
  filters: Record<string, unknown> = {}
) {
  const rand = mulberry(eventType.length * 23);
  const today = new Date();
  const items = Array.from({ length: 200 }, (_, i) => {
    const stock = MOCK_STOCKS[i % MOCK_STOCKS.length];
    const annDate = shiftDate(today, -i - 1);
    const base: Record<string, unknown> = {
      tsCode: stock.tsCode,
      name: stock.name,
      annDate,
      industry: MOCK_INDUSTRIES[i % MOCK_INDUSTRIES.length],
    };
    if (eventType === 'FORECAST') {
      base.endDate = shiftDate(today, -90 - i);
      base.type = ['预增', '扭亏', '略增'][i % 3];
      base.pChangeMin = Number((20 + rand() * 80).toFixed(2));
      base.pChangeMax = Number((40 + rand() * 100).toFixed(2));
      base.summary = `${stock.name} 业绩预告同比增长`;
    } else if (eventType === 'HOLDER_INCREASE' || eventType === 'HOLDER_DECREASE') {
      base.holderName = `${stock.name} 股东 ${(i % 3) + 1}`;
      base.changeVol = Number((rand() * 1000).toFixed(2));
      base.changeRatio = Number((rand() * 5).toFixed(3));
    } else if (eventType === 'DIVIDEND_EX') {
      base.exDate = annDate;
      base.cashDiv = Number((rand() * 2).toFixed(2));
      base.cashDivTax = base.cashDiv;
      base.stkDiv = Number((rand() * 0.5).toFixed(2));
    } else if (eventType === 'SHARE_FLOAT') {
      base.floatDate = annDate;
      base.floatShare = Number((rand() * 5000).toFixed(2));
      base.floatRatio = Number((rand() * 8).toFixed(3));
    } else if (eventType === 'REPURCHASE') {
      base.expDate = shiftDate(today, 90 - i);
      base.vol = Number((rand() * 800).toFixed(2));
      base.amount = Number((rand() * 30000).toFixed(2));
    } else if (eventType === 'AUDIT_QUALIFIED') {
      base.endDate = shiftDate(today, -90 - i);
      base.auditResult = ['保留意见', '无法表示意见', '否定意见'][i % 3];
      base.auditAgency = '安永华明会计师事务所';
    } else if (eventType === 'DISCLOSURE') {
      base.endDate = shiftDate(today, -90 - i);
      base.actualDate = annDate;
    }
    return base;
  });
  const matches = items.filter((row) => {
    const date = String(row.actualDate ?? row.floatDate ?? row.exDate ?? row.annDate);
    return (
      (!filters.tsCode || row.tsCode === filters.tsCode) &&
      (!filters.startDate || date >= String(filters.startDate)) &&
      (!filters.endDate || date <= String(filters.endDate))
    );
  });
  return { total: matches.length, items: matches.slice(page * pageSize, (page + 1) * pageSize) };
}

// ── signal history (richer) ─────────────────────────────────────────────────

export function getMockSignalHistory(
  page: number,
  pageSize: number,
  body: Record<string, unknown> = {}
) {
  const items = Array.from({ length: 80 }, (_, i) => {
    const stock = MOCK_STOCKS[i % MOCK_STOCKS.length];
    const id = i + 1;
    return {
      id,
      ruleId: 1,
      tsCode: stock.tsCode,
      stockName: stock.name,
      eventDate: shiftDate(new Date(), -i - 1),
      signalType: (['BUY', 'SELL', 'WATCH'] as const)[i % 3],
      eventDetail: {
        type: '预增',
        pChangeMin: 30 + i,
        pChangeMax: 60 + i,
        summary: `${stock.name} 业绩预增 ${30 + i}%-${60 + i}%`,
      },
      triggeredAt: new Date(Date.now() - i * 3600_000).toISOString(),
      rule: { name: '业绩预增 BUY', eventType: 'FORECAST' },
    };
  });
  const matches = items.filter(
    (row) =>
      (!body.ruleId || row.ruleId === body.ruleId) &&
      (!body.tsCode || row.tsCode === body.tsCode) &&
      (!body.signalType || row.signalType === body.signalType) &&
      (!body.startDate || row.eventDate >= String(body.startDate)) &&
      (!body.endDate || row.eventDate <= String(body.endDate))
  );
  return {
    items: matches.slice(page * pageSize, (page + 1) * pageSize),
    total: matches.length,
    page: page + 1,
    pageSize,
  };
}
