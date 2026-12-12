import { it, vi, expect, describe, afterEach, expectTypeOf } from 'vitest';

import { apiClient } from '../client';
import {
  addHolding,
  getPnlToday,
  detectDrift,
  getPnlHistory,
  rebalancePlan,
  removeHolding,
  updateHolding,
  queryTradeLog,
  deleteRiskRule,
  getPerformance,
  deletePortfolio,
  tradeLogSummary,
  recordPortfolioTrade,
  listPortfolioCashEvents,
  recordPortfolioCashEvent,
  applyPortfolioShareAction,
  createApplyBacktestIdempotencyKey,
  createHoldingMutationIdempotencyKey,
  createPortfolioAccountingIdempotencyKey,
} from '../portfolio';

import type { PortfolioKind, PortfolioCreated, PortfolioListItem } from '../portfolio';

vi.mock('../client', () => ({ apiClient: { post: vi.fn() } }));

// ----------------------------------------------------------------------

describe('portfolio holding mutation API contract', () => {
  it('删除组合、持仓和风控规则使用服务端 success 回执', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ success: true });
    const deletion = deletePortfolio({ portfolioId: 'p' });
    const removal = removeHolding({ holdingId: 'h', idempotencyKey: 'remove-h-1' });
    const rule = deleteRiskRule({ ruleId: 'r' });
    expectTypeOf(deletion).toEqualTypeOf<Promise<{ success: boolean }>>();
    expectTypeOf(removal).toEqualTypeOf(deletion);
    expectTypeOf(rule).toEqualTypeOf(deletion);
    await expect(Promise.all([deletion, removal, rule])).resolves.toEqual([
      { success: true },
      { success: true },
      { success: true },
    ]);
  });
  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it('generates a new server-valid key for each holding action', () => {
    vi.stubGlobal('crypto', {
      randomUUID: vi
        .fn()
        .mockReturnValueOnce('11111111-1111-4111-8111-111111111111')
        .mockReturnValueOnce('22222222-2222-4222-8222-222222222222'),
    });

    const addKey = createHoldingMutationIdempotencyKey('add');
    const retryKey = createHoldingMutationIdempotencyKey('add');

    expect(addKey).toMatch(/^portfolio-holding:add:/);
    expect(addKey.length).toBeGreaterThanOrEqual(8);
    expect(addKey.length).toBeLessThanOrEqual(128);
    expect(retryKey).not.toBe(addKey);
  });

  it('generates a server-valid key for applying a backtest', () => {
    vi.stubGlobal('crypto', {
      randomUUID: vi.fn().mockReturnValue('33333333-3333-4333-8333-333333333333'),
    });

    const key = createApplyBacktestIdempotencyKey();

    expect(key).toMatch(/^portfolio-apply-backtest:/);
    expect(key.length).toBeGreaterThanOrEqual(8);
    expect(key.length).toBeLessThanOrEqual(128);
  });

  it('sends required fresh idempotency keys with add, update, and remove bodies', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({});

    const addKey = createHoldingMutationIdempotencyKey('add');
    await addHolding({
      portfolioId: 'portfolio-1',
      tsCode: '000001.SZ',
      quantity: 100,
      avgCost: 12.5,
      idempotencyKey: addKey,
    });
    expect(apiClient.post).toHaveBeenLastCalledWith('/api/portfolio/holding/add', {
      portfolioId: 'portfolio-1',
      tsCode: '000001.SZ',
      quantity: 100,
      avgCost: 12.5,
      idempotencyKey: addKey,
    });

    const updateKey = createHoldingMutationIdempotencyKey('update');
    await updateHolding({
      holdingId: 'holding-1',
      quantity: 200,
      avgCost: 13,
      idempotencyKey: updateKey,
    });
    expect(apiClient.post).toHaveBeenLastCalledWith('/api/portfolio/holding/update', {
      holdingId: 'holding-1',
      quantity: 200,
      avgCost: 13,
      idempotencyKey: updateKey,
    });

    const removeKey = createHoldingMutationIdempotencyKey('remove');
    await removeHolding({ holdingId: 'holding-1', idempotencyKey: removeKey });
    expect(apiClient.post).toHaveBeenLastCalledWith('/api/portfolio/holding/remove', {
      holdingId: 'holding-1',
      idempotencyKey: removeKey,
    });
  });
});

describe('portfolio accounting API contract', () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it('narrows portfolio capabilities to research-only paper portfolios', () => {
    expectTypeOf<PortfolioKind>().toEqualTypeOf<'PAPER'>();
    expectTypeOf<NonNullable<PortfolioCreated['executionMode']>>().toEqualTypeOf<'RESEARCH_ONLY'>();
    expectTypeOf<NonNullable<PortfolioCreated['liveTradingSupported']>>().toEqualTypeOf<false>();
    expectTypeOf<
      NonNullable<PortfolioListItem['executionMode']>
    >().toEqualTypeOf<'RESEARCH_ONLY'>();
    expectTypeOf<NonNullable<PortfolioListItem['liveTradingSupported']>>().toEqualTypeOf<false>();
  });

  it('generates server-valid accounting idempotency keys for every mutation scope', () => {
    vi.stubGlobal('crypto', {
      randomUUID: vi
        .fn()
        .mockReturnValueOnce('11111111-1111-4111-8111-111111111111')
        .mockReturnValueOnce('22222222-2222-4222-8222-222222222222')
        .mockReturnValueOnce('33333333-3333-4333-8333-333333333333'),
    });

    const keys = [
      createPortfolioAccountingIdempotencyKey('trade'),
      createPortfolioAccountingIdempotencyKey('cash'),
      createPortfolioAccountingIdempotencyKey('corporate-action'),
    ];

    expect(keys[0]).toMatch(/^portfolio-accounting:trade:/);
    expect(keys[1]).toMatch(/^portfolio-accounting:cash:/);
    expect(keys[2]).toMatch(/^portfolio-accounting:corporate-action:/);
    expect(new Set(keys).size).toBe(3);
    keys.forEach((key) => {
      expect(key.length).toBeGreaterThanOrEqual(8);
      expect(key.length).toBeLessThanOrEqual(128);
    });
  });

  it('posts trade, cash, cash-list, and share-action payloads in request bodies', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({});
    const trade = {
      portfolioId: 'portfolio-1',
      tsCode: '000001.SZ',
      side: 'BUY' as const,
      quantity: 100,
      price: 12.5,
      commission: 5,
      tax: 1,
      effectiveDate: '20260828',
      idempotencyKey: 'portfolio-trade-0001',
    };
    const cash = {
      portfolioId: 'portfolio-1',
      eventType: 'DIVIDEND' as const,
      amount: 100,
      tsCode: '000001.SZ',
      effectiveDate: '20260828',
      idempotencyKey: 'portfolio-cash-0001',
      memo: '2026 年中期分红',
    };
    const list = {
      portfolioId: 'portfolio-1',
      startDate: '20260801',
      endDate: '20260828',
      page: 2,
      pageSize: 50,
    };
    const shareAction = {
      portfolioId: 'portfolio-1',
      tsCode: '000001.SZ',
      actionType: 'STOCK_DIVIDEND' as const,
      newQuantity: 1200,
      effectiveDate: '20260828',
      recordDate: '20260827',
      idempotencyKey: 'portfolio-action-0001',
    };

    await recordPortfolioTrade(trade);
    expect(apiClient.post).toHaveBeenLastCalledWith('/api/portfolio/trade/record', trade);
    await recordPortfolioCashEvent(cash);
    expect(apiClient.post).toHaveBeenLastCalledWith('/api/portfolio/cash/record', cash);
    await listPortfolioCashEvents(list);
    expect(apiClient.post).toHaveBeenLastCalledWith('/api/portfolio/cash/list', list);
    await applyPortfolioShareAction(shareAction);
    expect(apiClient.post).toHaveBeenLastCalledWith(
      '/api/portfolio/corporate-action/apply',
      shareAction
    );
  });

  it('preserves signed cash amounts, nullable ledger fields, and research-only execution mode', async () => {
    const response = {
      total: 1,
      page: 1,
      pageSize: 20,
      cashBalance: 98_995,
      items: [
        {
          id: 'cash-1',
          portfolioId: 'portfolio-1',
          userId: 7,
          holdingEventId: 'holding-event-1',
          tsCode: '000001.SZ',
          eventType: 'TRADE_BUY' as const,
          amount: -1005,
          balanceAfter: 98_995,
          externalFlow: false,
          realizedPnlDelta: -5,
          isEstimated: false,
          effectiveDate: '20260828',
          occurredAt: '2026-08-28T10:00:00.000Z',
          idempotencyKey: 'ledger:trade-1',
          source: 'MANUAL_TRADE',
          metadata: null,
        },
      ],
    };
    vi.mocked(apiClient.post).mockResolvedValueOnce(response);

    const result = await listPortfolioCashEvents({ portfolioId: 'portfolio-1' });

    expect(result).toEqual(response);
    expect(result.items[0]).toMatchObject({ amount: -1005, realizedPnlDelta: -5 });

    vi.mocked(apiClient.post).mockResolvedValueOnce({
      portfolioId: 'portfolio-1',
      holdingId: null,
      eventId: 'cash-2',
      cashEventId: 'cash-2',
      effectiveDate: '20260828',
      cashBalance: 99_995,
      executionMode: 'RESEARCH_ONLY',
    });
    const mutation = await recordPortfolioCashEvent({
      portfolioId: 'portfolio-1',
      eventType: 'FEE',
      amount: 5,
      effectiveDate: '20260828',
      idempotencyKey: 'portfolio-cash-0002',
    });
    expect(mutation).toMatchObject({ holdingId: null, executionMode: 'RESEARCH_ONLY' });
  });

  it('preserves v2 accounting fields in today and historical PnL responses', async () => {
    vi.mocked(apiClient.post)
      .mockResolvedValueOnce({
        tradeDate: '20260828',
        todayPnl: 120,
        todayPnlPct: 0.0012,
        byHolding: [],
        totalAssets: 100_120,
        totalPnl: 120,
        realizedPnl: null,
        unrealizedPnl: 120,
        qualityFlags: ['LEGACY_REALIZED_PNL_UNAVAILABLE'],
      })
      .mockResolvedValueOnce([
        {
          date: '2026-08-28T00:00:00.000Z',
          marketValue: 10_120,
          costBasis: 10_000,
          cash: 90_000,
          totalAssets: 100_120,
          netContributions: 100_000,
          totalPnl: 120,
          realizedPnl: null,
          unrealizedPnl: 120,
          nav: 1.0012,
          qualityFlags: [],
          algorithmVersion: 'portfolio-nav.v2-cash-ledger',
        },
      ]);

    const today = await getPnlToday({ portfolioId: 'portfolio-1' });
    const history = await getPnlHistory({
      portfolioId: 'portfolio-1',
      startDate: '20260801',
      endDate: '20260828',
    });

    expect(today).toMatchObject({
      totalAssets: 100_120,
      totalPnl: 120,
      realizedPnl: null,
      unrealizedPnl: 120,
      qualityFlags: ['LEGACY_REALIZED_PNL_UNAVAILABLE'],
    });
    expect(history[0]).toMatchObject({
      cash: 90_000,
      netContributions: 100_000,
      totalPnl: 120,
      realizedPnl: null,
      algorithmVersion: 'portfolio-nav.v2-cash-ledger',
    });
  });
});

describe('portfolio analysis API adapters', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('maps the server rebalance plan while preserving action quantities', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      portfolioId: 'portfolio-1',
      portfolioName: '长期组合',
      refDate: '2026-08-08',
      totalValue: 500_000,
      items: [
        {
          tsCode: '000001.SZ',
          stockName: '平安银行',
          currentShares: 100,
          currentPrice: 12.5,
          currentMarketValue: 1_250,
          currentWeight: 0.0025,
          targetWeight: 0.1,
          targetShares: 4_000,
          targetMarketValue: 50_000,
          action: 'BUY',
          skipReason: null,
          deltaShares: 3_900,
          deltaAmount: 48_750,
          estimatedTradingCost: 12.19,
        },
      ],
      summary: {
        totalBuyAmount: 48_750,
        totalSellProceeds: 0,
        totalTradingCost: 12.19,
        buyCount: 1,
        sellCount: 0,
        adjustCount: 0,
        holdCount: 0,
        skipCount: 0,
        cashBefore: 100_000,
        cashAfter: 51_237.81,
        isFeasible: true,
      },
    });

    const request = {
      portfolioId: 'portfolio-1',
      targets: [{ tsCode: '000001.SZ', targetWeight: 0.1 }],
      omitUnspecified: 'SELL' as const,
      totalValue: 500_000,
    };
    const result = await rebalancePlan(request);

    expect(apiClient.post).toHaveBeenCalledWith('/api/portfolio/rebalance-plan', request);
    expect(result).toMatchObject({
      portfolioId: 'portfolio-1',
      totalValue: 500_000,
      priceDate: '2026-08-08',
      estimatedCost: 12.19,
      actions: [
        {
          tsCode: '000001.SZ',
          action: 'BUY',
          previousQuantity: 100,
          targetQuantity: 4_000,
          deltaQuantity: 3_900,
        },
      ],
      summary: { added: 1, updated: 0, removed: 0, unchanged: 0 },
    });
  });

  it('保留跳过原因、不可行状态和现金缺口', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      portfolioId: 'p',
      items: [{ tsCode: '000001.SZ', action: 'SKIP', skipReason: 'NO_PRICE', deltaShares: 0 }],
      summary: { skipCount: 1, cashAfter: -5, isFeasible: false, totalTradingCost: 5 },
    });
    const plan = await rebalancePlan({
      portfolioId: 'p',
      targets: [{ tsCode: '000001.SZ', targetWeight: 0 }],
    });
    expect(plan.actions[0]).toMatchObject({ action: 'SKIP', skipReason: 'NO_PRICE' });
    expect(plan.summary).toMatchObject({ skipped: 1, isFeasible: false, cashAfter: -5 });
  });

  it('renames server performance metrics and keeps the requested date range', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      portfolioId: 'portfolio-1',
      startDate: '2026-01-01',
      endDate: '2026-08-08',
      benchmarkTsCode: '000300.SH',
      dailySeries: [
        {
          date: '2026-08-08',
          portfolioNav: 1.08,
          benchmarkNav: 1.03,
          dailyReturn: 0.01,
          benchmarkReturn: 0.005,
          excessReturn: 0.005,
          cumulativeExcess: 0.05,
        },
      ],
      metrics: {
        totalReturn: 0.08,
        benchmarkTotalReturn: 0.03,
        cumulativeExcessReturn: 0.05,
        annualizedReturn: 0.12,
        annualizedVolatility: 0.18,
        trackingError: 0.07,
        informationRatio: 0.71,
        maxDrawdown: 0.04,
        sharpeRatio: 0.56,
      },
      accountingStatus: 'ESTIMATED',
      coverageStart: '2026-01-02',
      algorithmVersion: 'portfolio-nav.v2-cash-ledger',
      qualityFlags: ['CASH_LEDGER_ESTIMATED'],
    });

    const request = {
      portfolioId: 'portfolio-1',
      startDate: '20260101',
      endDate: '20260808',
      benchmarkTsCode: '000300.SH',
    };
    const result = await getPerformance(request);

    expect(apiClient.post).toHaveBeenCalledWith('/api/portfolio/performance', request);
    expect(result).toMatchObject({
      portfolioId: 'portfolio-1',
      startDate: '2026-01-01',
      endDate: '2026-08-08',
      benchmarkTsCode: '000300.SH',
      series: [{ date: '2026-08-08', portfolioNav: 1.08, benchmarkNav: 1.03 }],
      accountingStatus: 'ESTIMATED',
      coverageStart: '2026-01-02',
      algorithmVersion: 'portfolio-nav.v2-cash-ledger',
      qualityFlags: ['CASH_LEDGER_ESTIMATED'],
      metrics: {
        totalReturn: 0.08,
        annualizedReturn: 0.12,
        annualizedVolatility: 0.18,
        benchmarkReturn: 0.03,
        excessReturn: 0.05,
        trackingError: 0.07,
        informationRatio: 0.71,
        maxDrawdown: 0.04,
        sharpeRatio: 0.56,
      },
    });
  });

  it('maps drift flags and preserves unavailable position weights as null', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      portfolioId: 'portfolio-1',
      strategyId: 'strategy-1',
      tradeDate: '20260808',
      totalDriftScore: 0.35,
      isAlert: true,
      alertThreshold: 0.3,
      positionDrift: 0.2,
      weightDrift: 0.1,
      industryDrift: 0.05,
      items: [
        {
          tsCode: '600519.SH',
          stockName: '贵州茅台',
          actualWeight: null,
          targetWeight: 0.1,
          weightDiff: null,
          driftType: 'MISSING_IN_PORTFOLIO',
        },
      ],
      industryItems: [{ industry: '食品饮料', actualWeight: 0.15, targetWeight: 0.1, diff: 0.05 }],
    });

    const request = { portfolioId: 'portfolio-1', strategyId: 'strategy-1', alertThreshold: 0.3 };
    const result = await detectDrift(request);

    expect(apiClient.post).toHaveBeenCalledWith('/api/portfolio/drift-detection', request);
    expect(result).toEqual({
      portfolioId: 'portfolio-1',
      strategyId: 'strategy-1',
      tradeDate: '20260808',
      overallDrift: 0.35,
      isAlerting: true,
      alertThreshold: 0.3,
      items: [
        {
          tsCode: '600519.SH',
          stockName: '贵州茅台',
          actualWeight: null,
          targetWeight: 0.1,
          weightDiff: null,
          driftType: 'MISSING_IN_PORTFOLIO',
        },
      ],
      industryDrift: [{ industry: '食品饮料', actualWeight: 0.15, targetWeight: 0.1, diff: 0.05 }],
    });
  });
});

describe('portfolio trade log API adapters', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('maps Prisma rows from createdAt and keeps the missing amount as null', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      total: 1,
      page: 1,
      pageSize: 20,
      items: [
        {
          id: 'log-1',
          portfolioId: 'portfolio-1',
          userId: 7,
          tsCode: '000001.SZ',
          stockName: null,
          action: 'BUY',
          quantity: 100,
          price: null,
          reason: 'MANUAL',
          detail: null,
          createdAt: '2026-08-10T04:30:00.000Z',
        },
      ],
    });

    const { signal } = new AbortController();
    const result = await queryTradeLog(
      { portfolioId: 'portfolio-1', page: 1, pageSize: 20 },
      signal
    );

    expect(apiClient.post).toHaveBeenCalledWith(
      '/api/portfolio/trade-log',
      {
        portfolioId: 'portfolio-1',
        page: 1,
        pageSize: 20,
      },
      signal
    );
    expect(result.items[0]).toEqual({
      id: 'log-1',
      portfolioId: 'portfolio-1',
      tsCode: '000001.SZ',
      stockName: null,
      action: 'BUY',
      quantity: 100,
      price: null,
      amount: null,
      reason: 'MANUAL',
      createdAt: '2026-08-10T04:30:00.000Z',
    });
    expect(result.items[0]).not.toHaveProperty('tradeDate');
  });

  it('normalizes groupBy rows into count summaries without inventing amounts', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce([
      {
        action: 'BUY',
        reason: 'MANUAL',
        tsCode: '000001.SZ',
        stockName: null,
        _count: { id: 2 },
      },
      {
        action: 'BUY',
        reason: 'BACKTEST_IMPORT',
        tsCode: '600519.SH',
        stockName: '贵州茅台',
        _count: { id: 3 },
      },
      {
        action: 'SELL',
        reason: 'MANUAL',
        tsCode: '000001.SZ',
        stockName: '平安银行',
        _count: { id: 1 },
      },
    ]);

    const { signal } = new AbortController();
    const result = await tradeLogSummary({ portfolioId: 'portfolio-1' }, signal);

    expect(apiClient.post).toHaveBeenCalledWith(
      '/api/portfolio/trade-log/summary',
      {
        portfolioId: 'portfolio-1',
      },
      signal
    );
    expect(result).toEqual({
      portfolioId: 'portfolio-1',
      totalTrades: 6,
      totalBuyAmount: null,
      totalSellAmount: null,
      byAction: [
        { action: 'BUY', count: 5, totalAmount: null },
        { action: 'SELL', count: 1, totalAmount: null },
      ],
      byStock: [
        { tsCode: '000001.SZ', stockName: '平安银行', count: 3 },
        { tsCode: '600519.SH', stockName: '贵州茅台', count: 3 },
      ],
    });
  });
});
