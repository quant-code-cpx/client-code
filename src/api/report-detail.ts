import type {
  Report,
  ReportDetail,
  StockReportData,
  BacktestReportData,
  PortfolioReportData,
  StrategyResearchReportData,
} from './report';

type Row = Record<string, unknown>;

export class ReportFormatError extends Error {
  constructor() {
    super('报告数据格式异常，请重新生成报告');
    this.name = 'ReportFormatError';
  }
}

function isRecord(value: unknown): value is Row {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function record(value: unknown): Row {
  if (!isRecord(value)) throw new ReportFormatError();
  return value;
}

function list(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new ReportFormatError();
  return value;
}

function rows(value: unknown) {
  return list(value ?? []).map(record);
}

function text(value: unknown): string {
  if (typeof value !== 'string') throw new ReportFormatError();
  return value;
}

function nullableText(value: unknown) {
  return value == null ? null : text(value);
}

function numeric(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new ReportFormatError();
  return value;
}

function nullableNumber(value: unknown) {
  return value == null ? null : numeric(value);
}

/** 现行快照按列保存，旧版已按行保存。短列中的空缺不会造成后续日期错位。 */
function series(value: unknown, index: 'dates' | 'periods', fields: Record<string, string>): Row[] {
  if (Array.isArray(value)) return value.map(record);
  const source = record(value);
  const columns = Object.entries(fields).map(([field, column]) => ({
    field,
    values: list(source[column] ?? []),
  }));
  return list(source[index]).map((key, i) => {
    const point: Row = { [index === 'dates' ? 'date' : 'period']: text(key) };
    for (const { field, values } of columns) point[field] = values[i];
    return point;
  });
}

function monthKey(item: Row) {
  const key =
    typeof item.month === 'string' && !('year' in item)
      ? item.month
      : `${numeric(item.year)}-${String(numeric(item.month)).padStart(2, '0')}`;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(key)) throw new ReportFormatError();
  return key;
}

function backtest(data: Row): BacktestReportData {
  const strategy = record(data.strategy);
  const metrics = record(data.metrics);
  const nav = series(data.navCurve, 'dates', { nav: 'navValues', benchmark: 'benchmarkValues' });
  const drawdowns = series(data.drawdownCurve ?? [], 'dates', { drawdown: 'values' });
  return {
    strategy: {
      name: text(strategy.name),
      description: nullableText(strategy.description),
      params: record(strategy.params ?? {}),
    },
    metrics: {
      totalReturn: nullableNumber(metrics.totalReturn),
      annualReturn: nullableNumber(
        'annualizedReturn' in metrics ? metrics.annualizedReturn : metrics.annualReturn
      ),
      sharpe: nullableNumber('sharpeRatio' in metrics ? metrics.sharpeRatio : metrics.sharpe),
      maxDrawdown: nullableNumber(metrics.maxDrawdown),
      winRate: nullableNumber(metrics.winRate),
      profitLossRatio: nullableNumber(metrics.profitLossRatio),
      tradeCount: nullableNumber(metrics.tradeCount),
      calmarRatio: nullableNumber(metrics.calmarRatio),
      sortinoRatio: nullableNumber(metrics.sortinoRatio),
      volatility: nullableNumber(metrics.volatility),
      downsideDeviation: nullableNumber(metrics.downsideDeviation),
      informationRatio: nullableNumber(metrics.informationRatio),
      beta: nullableNumber(metrics.beta),
      alpha: nullableNumber(metrics.alpha),
      benchmarkReturn: nullableNumber(metrics.benchmarkReturn),
      benchmarkAnnualReturn: nullableNumber(metrics.benchmarkAnnualReturn),
      turnover: nullableNumber(metrics.turnover),
      hhi: nullableNumber(metrics.hhi),
    },
    navCurve: nav.flatMap((p) =>
      p.nav == null ? [] : [{ date: text(p.date), nav: numeric(p.nav) }]
    ),
    benchmarkCurve:
      data.benchmarkCurve == null
        ? nav.flatMap((p) =>
            p.benchmark == null ? [] : [{ date: text(p.date), nav: numeric(p.benchmark) }]
          )
        : rows(data.benchmarkCurve).map((p) => ({ date: text(p.date), nav: numeric(p.nav) })),
    drawdownCurve: drawdowns.flatMap((p) =>
      p.drawdown == null ? [] : [{ date: text(p.date), drawdown: numeric(p.drawdown) }]
    ),
    yearlyReturns:
      data.yearlyReturns == null
        ? null
        : rows(data.yearlyReturns).map((p) => ({
            year: text(p.year),
            strategy: numeric(p.strategy),
            benchmark: nullableNumber(p.benchmark),
          })),
    monthlyReturns: rows(data.monthlyReturns).map((item) => ({
      month: monthKey(item),
      return: nullableNumber(item.return),
    })),
    trades: rows(data.trades).map((item) => {
      const direction = item.side ?? item.direction;
      if (direction !== 'BUY' && direction !== 'SELL') throw new ReportFormatError();
      const fillType = item.fillType ?? null;
      if (
        fillType !== null &&
        fillType !== 'OPEN' &&
        fillType !== 'CLOSE' &&
        fillType !== 'VWAP' &&
        fillType !== 'TWAP'
      )
        throw new ReportFormatError();
      return {
        date: text(item.date),
        tsCode: text(item.tsCode),
        name: nullableText(item.name),
        direction,
        price: numeric(item.price),
        quantity: numeric(item.quantity),
        amount: numeric(item.amount),
        pnl: nullableNumber(item.pnl),
        commission: nullableNumber(item.commission),
        slippage: nullableNumber(item.slippage),
        tax: nullableNumber(item.tax),
        fillType,
      };
    }),
    endPositions: rows(data.endPositions).map((item) => ({
      tsCode: text(item.tsCode),
      name: nullableText(item.name),
      quantity: numeric(item.quantity),
      avgCost: nullableNumber(item.avgCost),
      marketValue: nullableNumber(item.marketValue),
      weight: nullableNumber(item.weight),
    })),
  };
}

function portfolio(data: Row): PortfolioReportData {
  const overview = record(data.overview);
  if (!('name' in overview || 'totalMarketValue' in overview || 'totalCost' in overview))
    throw new ReportFormatError();
  const totalMarketValue = nullableNumber(overview.totalMarketValue);
  const totalCost = nullableNumber(overview.totalCost);
  const holdings = rows(data.holdings);
  const attribution = data.attribution == null ? null : record(data.attribution);
  const tracking = data.tracking == null ? null : record(data.tracking);
  return {
    overview: {
      name: nullableText(overview.name) ?? '未命名组合',
      description: nullableText(overview.description),
      initialCash: nullableNumber(overview.initialCash),
      totalMarketValue,
      totalCost,
      totalPnl: nullableNumber(overview.totalPnl),
      unrealizedPnl:
        'unrealizedPnl' in overview
          ? nullableNumber(overview.unrealizedPnl)
          : totalMarketValue != null && totalCost != null
            ? totalMarketValue - totalCost
            : null,
      holdingCount: nullableNumber(overview.holdingCount) ?? holdings.length,
      createdAt: nullableText(overview.createdAt) ?? '',
    },
    holdings: holdings.map((item) => ({
      tsCode: text(item.tsCode),
      name: text(item.name ?? item.tsCode),
      quantity: numeric(item.quantity),
      avgCost: numeric(item.costPrice ?? item.avgCost),
      currentPrice: nullableNumber(item.currentPrice),
      marketValue: nullableNumber(item.marketValue),
      pnlPct: nullableNumber(item.pnlPct),
      weight: nullableNumber(item.weight),
      industry: nullableText(item.industry),
    })),
    industryDistribution: rows(data.industryDistribution).map((item) => ({
      industry: text(item.industry),
      stockCount: numeric(item.count ?? item.stockCount),
      totalMarketValue: nullableNumber(item.totalMarketValue),
      weight: nullableNumber(item.weight),
    })),
    attribution: attribution && {
      byIndustry: rows(attribution.byIndustry).map((p) => ({
        industry: text(p.industry),
        contribution: numeric(p.contribution),
      })),
      byStock: rows(attribution.byStock).map((p) => ({
        tsCode: text(p.tsCode),
        name: text(p.name),
        contribution: numeric(p.contribution),
      })),
      totalReturn: numeric(attribution.totalReturn),
      benchmarkReturn: nullableNumber(attribution.benchmarkReturn),
    },
    tracking: tracking && {
      benchmark: nullableText(tracking.benchmark),
      trackingError: nullableNumber(tracking.trackingError),
      informationRatio: nullableNumber(tracking.informationRatio),
      maxRelativeDrawdown: nullableNumber(tracking.maxRelativeDrawdown),
      relativeNavCurve:
        tracking.relativeNavCurve == null
          ? null
          : rows(tracking.relativeNavCurve).map((p) => ({
              date: text(p.date),
              relative: numeric(p.relative),
            })),
    },
  };
}

function multiples(p: Row) {
  return { pe: nullableNumber(p.pe), pb: nullableNumber(p.pb), ps: nullableNumber(p.ps) };
}

function stock(data: Row): StockReportData {
  const overview = record(data.overview);
  const prices = series(data.priceHistory, 'dates', {
    open: 'opens',
    high: 'highs',
    low: 'lows',
    close: 'closes',
    volume: 'volumes',
  });
  const financials = series(data.financialSummary ?? [], 'periods', {
    roe: 'roe',
    netProfitMargin: 'netProfitMargin',
    revenueYoyGrowth: 'revenueYoyGrowth',
  });
  const valuation = data.valuation == null ? null : record(data.valuation);
  const comparison = data.peerComparison == null ? null : record(data.peerComparison);
  return {
    overview: {
      tsCode: text(overview.tsCode),
      name: nullableText(overview.name),
      industry: nullableText(overview.industry),
      listDate: nullableText(overview.listDate),
      area: nullableText(overview.area),
    },
    priceHistory: prices.map((p) => ({
      date: text(p.date),
      open: nullableNumber(p.open),
      high: nullableNumber(p.high),
      low: nullableNumber(p.low),
      close: nullableNumber(p.close),
      volume: nullableNumber(p.volume),
    })),
    financialSummary: financials.map((p) => ({
      period: text(p.period),
      roe: nullableNumber(p.roe),
      netProfitMargin: nullableNumber(p.netProfitMargin),
      revenueYoyGrowth: nullableNumber(p.revenueYoyGrowth),
    })),
    top10Holders: rows(data.top10Holders).map((p) => ({
      holderName: nullableText(p.holderName),
      holdAmount: nullableNumber(p.holdAmount),
      holdRatio: nullableNumber(p.holdRatio),
    })),
    dividends: rows(data.dividends).map((p) => ({
      endDate: nullableText(p.endDate),
      divProc: nullableText(p.divProc),
      cashDivTax: nullableNumber(p.cashDivTax),
      stkDiv: nullableNumber(p.stkDiv),
    })),
    valuation: valuation && {
      history: rows(valuation.history).map((p) => ({ date: text(p.date), ...multiples(p) })),
      industryPercentile: multiples(record(valuation.industryPercentile)),
    },
    peerComparison: comparison && {
      industry: text(comparison.industry),
      peers: rows(comparison.peers).map((p) => ({
        tsCode: text(p.tsCode),
        name: text(p.name),
        marketCap: nullableNumber(p.marketCap),
        pe: nullableNumber(p.pe),
        pb: nullableNumber(p.pb),
        revenueGrowthYoy: nullableNumber(p.revenueGrowthYoy),
        netProfitGrowthYoy: nullableNumber(p.netProfitGrowthYoy),
        roe: nullableNumber(p.roe),
      })),
    },
  };
}

function research(data: Row): StrategyResearchReportData {
  const sections = record(data.sections);
  const overview = record(sections.overview);
  const performance =
    sections.backtestPerformance == null ? null : record(sections.backtestPerformance);
  const comparison =
    performance?.benchmarkComparison == null ? null : record(performance.benchmarkComparison);
  const holdings = sections.holdingsAnalysis == null ? null : record(sections.holdingsAnalysis);
  const risk = sections.riskAssessment == null ? null : record(sections.riskAssessment);
  const logs = sections.tradeLogs == null ? null : record(sections.tradeLogs);
  return {
    title: text(data.title),
    generatedAt: text(data.generatedAt),
    sections: {
      overview: {
        strategyName: text(overview.strategyName),
        strategyType: text(overview.strategyType),
        description: nullableText(overview.description),
        backtestRunId: text(overview.backtestRunId),
        portfolioId: nullableText(overview.portfolioId),
        createdAt: text(overview.createdAt),
      },
      backtestPerformance: performance && {
        totalReturn: nullableNumber(performance.totalReturn),
        annualReturn: nullableNumber(performance.annualReturn),
        sharpe: nullableNumber(performance.sharpe),
        maxDrawdown: nullableNumber(performance.maxDrawdown),
        informationRatio: nullableNumber(performance.informationRatio),
        winRate: nullableNumber(performance.winRate),
        volatility: nullableNumber(performance.volatility),
        benchmarkTsCode: nullableText(performance.benchmarkTsCode),
        benchmarkComparison: comparison && {
          annualReturn: nullableNumber(comparison.annualReturn),
          volatility: nullableNumber(comparison.volatility),
          excessReturn: nullableNumber(comparison.excessReturn),
        },
      },
      holdingsAnalysis: holdings && {
        topHoldings: rows(holdings.topHoldings).map((p) => ({
          tsCode: text(p.tsCode),
          stockName: nullableText(p.stockName),
          weight: nullableNumber(p.weight),
        })),
        industryDistribution: rows(holdings.industryDistribution).map((p) => ({
          industry: text(p.industry),
          weight: numeric(p.weight),
        })),
        snapshotDate: text(holdings.snapshotDate),
      },
      riskAssessment: risk && {
        maxDrawdown: nullableNumber(risk.maxDrawdown),
        volatility: nullableNumber(risk.volatility),
        beta: nullableNumber(risk.beta),
        var95: nullableNumber(risk.var95),
        concentrationHHI: nullableNumber(risk.concentrationHHI),
        violations: list(risk.violations ?? []),
      },
      tradeLogs: logs && {
        recentLogs: rows(logs.recentLogs).map((p) => ({
          tsCode: text(p.tsCode),
          stockName: nullableText(p.stockName),
          action: text(p.action),
          quantity: numeric(p.quantity),
          price: nullableNumber(p.price),
          reason: text(p.reason),
          createdAt: text(p.createdAt),
        })),
        summary: rows(logs.summary).map((p) => ({
          tsCode: text(p.tsCode),
          stockName: nullableText(p.stockName),
          action: text(p.action),
          reason: text(p.reason),
          _count: { id: numeric(record(p._count).id) },
        })),
      },
    },
  };
}

export function normalizeReportDetail(report: Report): ReportDetail {
  if (
    !isRecord(report) ||
    !report.id ||
    typeof report.id !== 'string' ||
    typeof report.title !== 'string' ||
    !['PENDING', 'GENERATING', 'FAILED', 'COMPLETED'].includes(report.status) ||
    !['JSON', 'HTML', 'PDF'].includes(report.format)
  )
    throw new ReportFormatError();
  const data = report.data == null ? null : record(report.data);
  if (report.status === 'COMPLETED' && report.format === 'JSON' && !data)
    throw new ReportFormatError();
  switch (report.type) {
    case 'BACKTEST':
      return { ...report, type: report.type, data: data && backtest(data) };
    case 'STOCK':
      return { ...report, type: report.type, data: data && stock(data) };
    case 'PORTFOLIO':
      return { ...report, type: report.type, data: data && portfolio(data) };
    case 'STRATEGY_RESEARCH':
      return { ...report, type: report.type, data: data && research(data) };
    default:
      throw new ReportFormatError();
  }
}
