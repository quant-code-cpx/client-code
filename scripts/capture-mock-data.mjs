#!/usr/bin/env node
/** 从本地开发后端采集候选响应到忽略目录。核对并脱敏后再逐个导入演示数据。 */
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';

import { validateMockResponse } from './mock-response.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = resolve(ROOT, 'out/mock-capture');
const TOKEN = process.env.MOCK_ACCESS_TOKEN?.trim();

async function post(url, body = {}) {
  const resp = await fetch(`http://localhost:3000${url}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}` },
    body: JSON.stringify(body),
    redirect: 'error',
  }).catch(() => null);
  if (!resp) return { __error: true };
  if (resp.status === 401) throw new Error('MOCK_ACCESS_TOKEN 已失效');
  if (!resp.ok) return { __error: true, status: resp.status };
  try {
    const response = await resp.json();
    validateMockResponse(response, TOKEN);
    return response;
  } catch {
    return { __error: true };
  }
}

// ---------------------------------------------------------------------------
// Endpoint definitions — grouped by controller
// Each entry: { name, url, body?, description }
// ---------------------------------------------------------------------------

function getCaptureDates() {
  const formatter = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' });
  const now = Date.now();
  const daysAgo = (days) => formatter.format(now - days * 86400000).replaceAll('-', '');
  return { today: daysAgo(0), monthAgo: daysAgo(30), yearAgo: daysAgo(365) };
}

function getEndpoints({ today, monthAgo, yearAgo }) {
  return {
    // ── Calendar ──
    calendar: [
      { name: 'upcoming', url: '/api/calendar/upcoming', body: {} },
      { name: 'range', url: '/api/calendar/range', body: { startDate: monthAgo, endDate: today } },
    ],

    // ── Notification ──
    notification: [
      { name: 'list', url: '/api/notification/list', body: { page: 1, pageSize: 20 } },
      { name: 'unreadCount', url: '/api/notification/unread-count', body: {} },
      { name: 'preferences', url: '/api/notification/preferences', body: {} },
    ],

    // ── Stock ──
    stock: [
      { name: 'list', url: '/api/stock/list', body: { page: 1, pageSize: 20 } },
      { name: 'search', url: '/api/stock/search', body: { keyword: '平安' } },
      { name: 'detail', url: '/api/stock/detail', body: { code: '000001.SZ' } },
      {
        name: 'detail_overview',
        url: '/api/stock/detail/overview',
        body: { code: '000001.SZ' },
      },
      {
        name: 'detail_chart',
        url: '/api/stock/detail/chart',
        body: {
          tsCode: '000001.SZ',
          period: 'D',
          adjustType: 'qfq',
          startDate: yearAgo,
          endDate: today,
        },
      },
      {
        name: 'detail_moneyFlow',
        url: '/api/stock/detail/money-flow',
        body: { tsCode: '000001.SZ', startDate: monthAgo, endDate: today },
      },
      {
        name: 'detail_todayFlow',
        url: '/api/stock/detail/today-flow',
        body: { code: '000001.SZ' },
      },
      {
        name: 'detail_financials',
        url: '/api/stock/detail/financials',
        body: { tsCode: '000001.SZ' },
      },
      {
        name: 'detail_shareholders',
        url: '/api/stock/detail/shareholders',
        body: { tsCode: '000001.SZ' },
      },

      {
        name: 'detail_financing',
        url: '/api/stock/detail/financing',
        body: { tsCode: '000001.SZ' },
      },
      {
        name: 'detail_financialStatements',
        url: '/api/stock/detail/financial-statements',
        body: { tsCode: '000001.SZ' },
      },
      {
        name: 'detail_technicalIndicators',
        url: '/api/stock/detail/analysis/technical',
        body: { tsCode: '000001.SZ', startDate: monthAgo, endDate: today },
      },
      {
        name: 'detail_timingSignals',
        url: '/api/stock/detail/analysis/timing-signals',
        body: { tsCode: '000001.SZ' },
      },
      {
        name: 'detail_chipDistribution',
        url: '/api/stock/detail/analysis/chip-distribution',
        body: { tsCode: '000001.SZ' },
      },
      {
        name: 'detail_margin',
        url: '/api/stock/detail/analysis/margin',
        body: { tsCode: '000001.SZ', startDate: monthAgo, endDate: today },
      },
      {
        name: 'detail_relativeStrength',
        url: '/api/stock/detail/analysis/relative-strength',
        body: { tsCode: '000001.SZ' },
      },
      {
        name: 'detail_mainMoneyFlow',
        url: '/api/stock/detail/main-money-flow',
        body: { tsCode: '000001.SZ', startDate: monthAgo, endDate: today },
      },
      {
        name: 'detail_shareCapital',
        url: '/api/stock/detail/share-capital',
        body: { tsCode: '000001.SZ' },
      },
      {
        name: 'detail_concepts',
        url: '/api/stock/detail/concepts',
        body: { tsCode: '000001.SZ' },
      },
      {
        name: 'detail_factors',
        url: '/api/stock/detail/analysis/factors',
        body: { tsCode: '000001.SZ' },
      },
      {
        name: 'detail_factorsLatest',
        url: '/api/stock/detail/analysis/factors/latest',
        body: { tsCode: '000001.SZ' },
      },
    ],

    // ── Screener ──
    screener: [
      { name: 'screener', url: '/api/stock/screener', body: { page: 1, pageSize: 20 } },
      { name: 'presets', url: '/api/stock/screener/presets', body: {} },
      { name: 'industries', url: '/api/stock/industries', body: {} },
      { name: 'areas', url: '/api/stock/areas', body: {} },
      { name: 'strategies_list', url: '/api/stock/screener/strategies/list', body: {} },
    ],

    // ── Market ──
    market: [
      { name: 'indexQuote', url: '/api/market/index-quote', body: {} },
      {
        name: 'indexTrend',
        url: '/api/market/index-trend',
        body: { ts_code: '000001.SH', period: '3m' },
      },
      { name: 'sentiment', url: '/api/market/sentiment', body: {} },
      { name: 'changeDistribution', url: '/api/market/change-distribution', body: {} },
      { name: 'sentimentTrend', url: '/api/market/sentiment-trend', body: { days: 30 } },
      { name: 'sectorRanking', url: '/api/market/sector-ranking', body: {} },
      { name: 'volumeOverview', url: '/api/market/volume-overview', body: {} },
      { name: 'marketBreadth', url: '/api/market/market-breadth', body: {} },
      { name: 'valuation', url: '/api/market/valuation', body: {} },
      { name: 'valuationTrend', url: '/api/market/valuation-trend', body: { period: '1y' } },
      { name: 'moneyFlow', url: '/api/market/money-flow', body: {} },
      { name: 'moneyFlowTrend', url: '/api/market/money-flow-trend', body: { days: 30 } },
      { name: 'sectorFlowRanking', url: '/api/market/sector-flow-ranking', body: {} },
      {
        name: 'sectorFlowTrend',
        url: '/api/market/sector-flow-trend',
        body: { ts_code: '801780.SI', days: 30 },
      },
      { name: 'hsgtFlow', url: '/api/market/hsgt-flow', body: {} },
      { name: 'hsgtTrend', url: '/api/market/hsgt-trend', body: { period: '1m' } },
      { name: 'mainFlowRanking', url: '/api/market/main-flow-ranking', body: {} },
      {
        name: 'stockFlowDetail',
        url: '/api/market/stock-flow-detail',
        body: { ts_code: '000001.SZ' },
      },
      { name: 'sectorFlow', url: '/api/market/sector-flow', body: {} },
      { name: 'conceptList', url: '/api/market/concept/list', body: { page: 1, pageSize: 20 } },
      {
        name: 'conceptMembers',
        url: '/api/market/concept/members',
        body: { tsCode: '000001.SH', page: 1, pageSize: 20 },
      },
    ],

    // ── Industry Rotation ──
    'industry-rotation': [
      { name: 'overview', url: '/api/industry-rotation/overview', body: {} },
      { name: 'heatmap', url: '/api/industry-rotation/heatmap', body: { period: '1M' } },
      { name: 'momentumRanking', url: '/api/industry-rotation/momentum-ranking', body: {} },
      {
        name: 'returnComparison',
        url: '/api/industry-rotation/return-comparison',
        body: { industries: ['银行', '白酒', '保险'], period: '1M' },
      },
      { name: 'flowAnalysis', url: '/api/industry-rotation/flow-analysis', body: {} },
      { name: 'valuation', url: '/api/industry-rotation/valuation', body: {} },
      { name: 'detail', url: '/api/industry-rotation/detail', body: { industry: '银行' } },
    ],

    // ── Heatmap ──
    heatmap: [
      { name: 'data', url: '/api/heatmap/data', body: {} },
      {
        name: 'snapshotHistory',
        url: '/api/heatmap/snapshot/history',
        body: { trade_date: today },
      },
    ],

    // ── Index Detail ──
    'index-detail': [
      { name: 'list', url: '/api/index/list', body: {} },
      {
        name: 'daily',
        url: '/api/index/daily',
        body: { ts_code: '000001.SH', start_date: monthAgo, end_date: today },
      },
      { name: 'constituents', url: '/api/index/constituents', body: { index_code: '000300.SH' } },
    ],

    // ── Factor ──
    factor: [
      { name: 'library', url: '/api/factor/library', body: {} },
      { name: 'detail', url: '/api/factor/detail', body: { factorName: 'pe_ttm' } },
      {
        name: 'values',
        url: '/api/factor/values',
        body: { factorName: 'pe_ttm', tradeDate: today },
      },
      {
        name: 'ic',
        url: '/api/factor/analysis/ic',
        body: { factorName: 'pe_ttm', startDate: yearAgo, endDate: today },
      },
      {
        name: 'quantile',
        url: '/api/factor/analysis/quantile',
        body: { factorName: 'pe_ttm', startDate: yearAgo, endDate: today },
      },
      {
        name: 'decay',
        url: '/api/factor/analysis/decay',
        body: { factorName: 'pe_ttm', startDate: yearAgo, endDate: today },
      },
      {
        name: 'distribution',
        url: '/api/factor/analysis/distribution',
        body: { factorName: 'pe_ttm', tradeDate: today },
      },
      {
        name: 'correlation',
        url: '/api/factor/analysis/correlation',
        body: { factorNames: ['pe_ttm', 'pb'], tradeDate: today },
      },
      {
        name: 'screening',
        url: '/api/factor/screening',
        body: {
          conditions: [{ factorName: 'pe_ttm', operator: 'lt', value: 50 }],
          tradeDate: today,
          page: 1,
          pageSize: 20,
        },
      },
    ],

    // ── Backtest ──
    backtest: [
      { name: 'strategyTemplates', url: '/api/backtests/strategy-templates', body: {} },
      { name: 'runsList', url: '/api/backtests/runs/list', body: { page: 1, pageSize: 20 } },
      {
        name: 'walkForwardList',
        url: '/api/backtests/walk-forward/runs/list',
        body: { page: 1, pageSize: 20 },
      },
    ],

    // ── Portfolio ──
    portfolio: [
      { name: 'list', url: '/api/portfolio/list', body: {} },
      // Detail endpoints need a portfolio ID — we'll try to get one from the list
    ],

    // ── Strategy ──
    strategy: [
      { name: 'list', url: '/api/strategies/list', body: { page: 1, pageSize: 20 } },
      { name: 'schemas', url: '/api/strategies/schemas', body: {} },
    ],

    // ── Strategy Draft ──
    'strategy-draft': [{ name: 'list', url: '/api/strategy-draft/list', body: {} }],

    // ── Screener Subscription ──
    'screener-subscription': [
      { name: 'list', url: '/api/screener-subscription/list', body: { page: 1, pageSize: 20 } },
    ],

    // ── Watchlist ──
    watchlist: [
      { name: 'list', url: '/api/watchlist/list', body: {} },
      { name: 'summary', url: '/api/watchlist/summary', body: {} },
      { name: 'overview', url: '/api/watchlist/overview', body: {} },
    ],

    // ── Alert ──
    alert: [
      {
        name: 'calendar',
        url: '/api/alert/calendar/list',
        body: { startDate: monthAgo, endDate: today },
      },
      { name: 'priceRules', url: '/api/alert/price-rules/list', body: {} },
      { name: 'anomalies', url: '/api/alert/anomalies/list', body: { page: 1, pageSize: 20 } },
    ],

    // ── Signal ──
    signal: [
      { name: 'activations', url: '/api/signal/strategies/list', body: {} },
      { name: 'latest', url: '/api/signal/latest', body: {} },
      {
        name: 'history',
        url: '/api/signal/history',
        body: { strategyId: 'any', page: 1, pageSize: 20 },
      },
    ],

    // ── Event Study ──
    'event-study': [
      { name: 'eventTypes', url: '/api/event-study/event-types/list', body: {} },
      { name: 'signalRules', url: '/api/event-study/signal-rules/list', body: {} },
    ],

    // ── Report ──
    report: [{ name: 'list', url: '/api/report/list', body: { page: 1, pageSize: 20 } }],

    // ── Research Note ──
    'research-note': [
      { name: 'list', url: '/api/research-note/list', body: { page: 1, pageSize: 20 } },
      { name: 'tags', url: '/api/research-note/tags', body: {} },
    ],

    // ── Pattern ──
    pattern: [{ name: 'templates', url: '/api/pattern/templates/list', body: {} }],

    // ── User Management ──
    'user-manage': [
      { name: 'profile', url: '/api/user/profile/detail', body: {} },
      { name: 'list', url: '/api/user/list', body: { page: 1, pageSize: 20 } },
      { name: 'auditLogs', url: '/api/user/audit-log/list', body: { page: 1, pageSize: 20 } },
    ],

    // ── Tushare Sync ──
    'tushare-sync': [
      { name: 'plans', url: '/api/tushare/admin/plans', body: {} },
      { name: 'cacheStats', url: '/api/tushare/admin/cache/stats', body: {} },
      { name: 'qualityReport', url: '/api/tushare/admin/quality/report', body: {} },
      { name: 'qualitySummary', url: '/api/tushare/admin/quality/summary', body: {} },
      { name: 'qualityHealth', url: '/api/tushare/admin/quality/health', body: {} },
      { name: 'syncLogs', url: '/api/tushare/admin/sync-logs', body: { page: 1, pageSize: 20 } },
      { name: 'syncLogsSummary', url: '/api/tushare/admin/sync-logs/summary', body: {} },
      { name: 'retryQueue', url: '/api/tushare/admin/retry-queue', body: {} },
      { name: 'syncStatusOverview', url: '/api/tushare/admin/sync-status-overview', body: {} },
      { name: 'dataGaps', url: '/api/tushare/admin/quality/gaps', body: {} },
      {
        name: 'validationLogs',
        url: '/api/tushare/admin/validation-logs',
        body: { page: 1, pageSize: 20 },
      },
      { name: 'repairQueueStatus', url: '/api/tushare/admin/quality/repair-status', body: {} },
    ],
  };
}

// ---------------------------------------------------------------------------
// Dynamic detail capture — use IDs from list responses
// ---------------------------------------------------------------------------

async function captureDetailEndpoints(controllerData, { today, monthAgo }) {
  // 只读已存在 JSON 样本的详情，禁止采集过程中创建回测或其他后台任务。
  const extras = {};
  const portfolioId = controllerData.portfolio?.list?.data?.[0]?.id;
  if (portfolioId) {
    const query = { portfolioId };
    extras.portfolio = {
      detail: await post('/api/portfolio/detail', query),
      pnlToday: await post('/api/portfolio/pnl/today', query),
      pnlHistory: await post('/api/portfolio/pnl/history', {
        portfolioId,
        startDate: monthAgo,
        endDate: today,
      }),
      riskIndustry: await post('/api/portfolio/risk/industry', query),
      riskPosition: await post('/api/portfolio/risk/position', query),
      riskMarketCap: await post('/api/portfolio/risk/market-cap', query),
      riskBeta: await post('/api/portfolio/risk/beta', query),
      riskRules: await post('/api/portfolio/rule/list', query),
      driftDetection: await post('/api/portfolio/drift-detection', query),
    };
  }

  const noteId = controllerData['research-note']?.list?.data?.notes?.[0]?.id;
  if (noteId) {
    extras['research-note'] = {
      detail: await post('/api/research-note/detail', { id: noteId }),
      stockNotes: await post('/api/research-note/stock', { tsCode: '000001.SZ' }),
    };
  }

  const userId = controllerData['user-manage']?.list?.data?.items?.[0]?.id;
  if (userId) {
    extras['user-manage'] = { detail: await post('/api/user/detail', { id: userId }) };
  }

  return extras;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  if (process.env.npm_lifecycle_event === 'mock:generate:fetch') {
    console.warn('mock:generate:fetch 兼容入口，请改用 yarn mock:capture。');
  }
  if (!TOKEN) {
    throw new Error(
      '请先设置本地演示账户的 MOCK_ACCESS_TOKEN。离线更新请使用 yarn mock:generate。'
    );
  }

  mkdirSync(DATA_DIR, { recursive: true });

  const dates = getCaptureDates();
  const endpoints = getEndpoints(dates);
  const controllerData = {};
  let totalEndpoints = 0;
  let successCount = 0;
  let errorCount = 0;

  // Phase 1: Capture all list/base endpoints
  for (const [controller, eps] of Object.entries(endpoints)) {
    console.log(`\n📁 ${controller} (${eps.length} endpoints)`);
    controllerData[controller] = {};

    for (const ep of eps) {
      totalEndpoints++;
      process.stdout.write(`  ⏳ ${ep.name}...`);
      const result = await post(ep.url, ep.body || {});

      if (result?.__error) {
        console.log(`已跳过无效响应 ${result.status ?? ''}`);
        errorCount++;
      } else {
        const dataSize = JSON.stringify(result).length;
        console.log(` ✅ (${(dataSize / 1024).toFixed(1)} KB)`);
        successCount++;
        controllerData[controller][ep.name] = result;
      }
    }
  }

  // Phase 2: Capture detail endpoints using IDs from list responses
  console.log('\n📋 Capturing detail endpoints...');
  const extras = await captureDetailEndpoints(controllerData, dates);

  // Merge extras into controllerData
  for (const [controller, data] of Object.entries(extras)) {
    controllerData[controller] = { ...controllerData[controller], ...data };
  }

  // 采集结果不直接覆盖已提交的演示数据。
  for (const [controller, data] of Object.entries(controllerData)) {
    for (const [key, response] of Object.entries(data)) {
      if (response?.__error) {
        errorCount++;
        continue;
      }
      const dir = resolve(DATA_DIR, controller);
      mkdirSync(dir, { recursive: true });
      writeFileSync(resolve(dir, key + '.json'), JSON.stringify(response, null, 2), {
        mode: 0o600,
      });
    }
  }
  console.log(`基础接口成功 ${successCount}/${totalEndpoints}，共跳过 ${errorCount} 个无效响应。`);
  console.log(`候选样本位于 ${DATA_DIR}，请核对并脱敏后使用 yarn mock:generate 导入。`);
  if (errorCount > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
