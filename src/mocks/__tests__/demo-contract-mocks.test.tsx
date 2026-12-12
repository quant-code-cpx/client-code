import type { NewsHighlightsResponse } from 'src/api/news';
import type { ValidateBacktestRunResponse } from 'src/api/backtest';
import type { IndustryDictMappingResponse } from 'src/api/industry-dict';

import { setupServer } from 'msw/node';
import { screen } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';

import { BacktestValidatePanel } from 'src/sections/backtest/backtest-validate-panel';

import { handlers } from '../handlers';

const server = setupServer(...handlers);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`http://localhost${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const payload = (await response.json()) as { data: T };
  return payload.data;
}

it('演示搜索按股票名称、拼音与代码过滤；自定义池规模随验证请求变化', async () => {
  for (const keyword of ['平安', 'zgpa', '601318.SH']) {
    expect(await post('/api/stock/list', { keyword })).toMatchObject({
      total: 1,
      items: [{ tsCode: '601318.SH' }],
    });
  }
  const res = await post<ValidateBacktestRunResponse>('/api/backtests/runs/validate', {
    universe: 'CUSTOM',
    customUniverseTsCodes: ['601318.SH', '601318.SH'],
  });
  expect(res.stats?.estimatedUniverseSize).toBe(1);
});

it('演示下拉根据实际输入过滤股票，自选组无持仓时保留空值', async () => {
  expect(await post('/api/stock/search', { keyword: '茅台' })).toEqual([
    expect.objectContaining({ tsCode: '600519.SH' }),
  ]);
  expect(await post('/api/stock/search', { keyword: '平安', limit: 1 })).toEqual([
    expect.objectContaining({ tsCode: '000001.SZ' }),
  ]);
  expect(await post('/api/watchlist/summary', { id: 1 })).toMatchObject({
    stockCount: 0,
    avgPctChg: null,
  });
  expect(await post('/api/watchlist/stocks/list', { id: 1 })).toEqual({ stocks: [] });
  expect(await post('/api/watchlist/stocks/batch/delete', { id: 1, stockIds: [1] })).toEqual({
    removed: 0,
  });
});

it('高股息演示按百分数筛选后排序、分页，排除缺失值', async () => {
  const res = await post<{ total: number; items: { dvTtm: number }[] }>('/api/stock/list', {
    minDvTtm: 3,
    sortBy: 'dvTtm',
    sortOrder: 'asc',
    pageSize: 3,
  });
  expect(res.total).toBe(12);
  expect(res.items).toHaveLength(3);
  const yields = res.items.map((item) => item.dvTtm);
  expect(yields.every((value) => value >= 3)).toBe(true);
  expect(yields).toEqual([...yields].sort((a, b) => a - b));
});

it('返回完整校验契约并可直接渲染回测校验面板', async () => {
  const validation = await post<ValidateBacktestRunResponse>('/api/backtests/runs/validate', {
    strategyType: 'SCREENING_ROTATION',
    strategyConfig: {},
    startDate: '20200101',
    endDate: '20260812',
    initialCapital: 1_000_000,
  });

  expect(validation).toMatchObject({
    isValid: true,
    warnings: [],
    errors: [],
    dataReadiness: {
      hasDaily: true,
      hasAdjFactor: true,
      hasTradeCal: true,
    },
    stats: { tradingDays: 242, estimatedUniverseSize: 5200 },
  });

  renderWithProviders(<BacktestValidatePanel validation={validation} loading={false} />);

  expect(screen.getByText('已通过')).toBeInTheDocument();
  expect(screen.getByText('5,200')).toBeInTheDocument();
});

it('首页新闻 Demo 响应满足运行时契约', async () => {
  const response = await post<NewsHighlightsResponse>('/api/news/articles/highlights', {
    scope: 'ALL',
    limit: 5,
  });

  expect(response).toMatchObject({
    rankingVersion: 'impact-v1',
    rankingStatus: 'READY',
    displayMode: 'HIGHLIGHTS',
    partial: false,
  });
  expect(response.items).toEqual([
    expect.objectContaining({ title: expect.stringContaining('示例'), impactLevel: 'MAJOR' }),
  ]);
});

it('行业字典 Demo 响应提供可用映射与覆盖信息', async () => {
  const response = await post<IndustryDictMappingResponse>('/api/industry/dict-mapping', {
    source: 'sw_l1',
    target: 'dc_industry',
    includeUnmatched: true,
  });

  expect(response.coverage).toMatchObject({ total: 3, matched: 2, unmatched: 1 });
  expect(response.items).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ swName: '食品饮料', dcTsCode: 'BK0438.DC' }),
      expect.objectContaining({ swName: '有色金属', dcTsCode: null }),
    ])
  );
});

it.each([
  ['/api/strategies/summary', 'totalCount'],
  ['/api/news/articles/list', 'items'],
  ['/api/news/coverage', 'feeds'],
  ['/api/backtests/comparisons/list', 'items'],
  ['/api/backtests/comparisons/detail', 'metrics'],
  ['/api/backtests/walk-forward/runs/detail', 'windows'],
  ['/api/backtests/runs/detail', 'summary'],
  ['/api/agent/admin/model-routing/summary', 'activeDeployments'],
  ['/api/agent/admin/model-adapters/list', 'items'],
  ['/api/agent/admin/model-deployments/list', 'items'],
  ['/api/agent/admin/model-connections/list', 'items'],
  ['/api/screener-subscription/validate', 'hasDuplicate'],
  ['/api/screener-subscription/preview', 'ruleFingerprint'],
  ['/api/screener-subscription/preview', 'executionMs'],
  ['/api/screener-subscription/metrics', 'catalogVersion'],
  ['/api/screener-subscription/detail', 'ruleSpec'],
  ['/api/screener-subscription/logs', 'logs'],
  ['/api/portfolio/rebalance-plan', 'summary.isFeasible'],
  ['/api/portfolio/detail', 'summary.totalAssets'],
])('演示接口 %s 返回可渲染的 %s 字段', async (url, path) => {
  expect(
    await post(url, { id: 1, runId: 'demo-run-1', wfRunId: 'demo-wf-1', groupId: 'demo-group-1' })
  ).toHaveProperty(path);
});

it('策略详情只为示例策略返回配置，不把未知 ID 显示为其他策略', async () => {
  const path = '/api/strategies/detail';
  expect(await post(path, { id: 'mock-strategy-1' })).toMatchObject({
    id: 'mock-strategy-1',
    strategyType: 'SCREENING_ROTATION',
    strategyConfig: { topN: 20 },
  });
  expect(await post(path, { id: 'missing' })).toBeNull();
  expect(await post('/api/strategies/versions', { strategyId: 'mock-strategy-1' })).toEqual([]);
});
