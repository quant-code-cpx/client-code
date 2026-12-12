/** @vitest-environment jsdom */
import type { ReactNode } from 'react';

import { expectTypeOf } from 'vitest';
import { screen } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';

import { ComparisonCreateView } from '../view/comparison-create-view';

import type { FactorRankingConfig, ComparisonStrategyFields } from '../types';

const { submit, detail } = vi.hoisted(() => ({ submit: vi.fn(), detail: vi.fn() }));
vi.mock('src/api/backtest', () => ({ getRunDetail: detail, createComparison: submit }));
vi.mock('src/api/stock', () => ({
  stockApi: { list: async () => ({ items: [{ tsCode: '000001.SZ', name: '平安银行' }] }) },
}));
vi.mock('src/routes/hooks', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('src/layouts/dashboard', () => ({
  DashboardContent: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock('src/components/iconify', () => ({ Iconify: () => null }));
vi.mock('src/components/date-picker', () => ({ DatePicker: () => null }));

const common = {
  startDate: '20250101',
  endDate: '20251231',
  benchmarkTsCode: '000300.SH',
  universe: 'CUSTOM',
  customUniverseTsCodes: ['000001.SZ', '600519.SH'],
  initialCapital: 500000,
  rebalanceFrequency: 'MONTHLY',
};
const custom = {
  strategyType: 'CUSTOM_POOL_REBALANCE',
  strategyConfig: {
    tsCodes: ['000001.SZ'],
    weightMode: 'CUSTOM',
    customWeights: [{ tsCode: '000001.SZ', weight: 1 }],
  },
};
const ma = { strategyType: 'MA_CROSS_SINGLE', strategyConfig: { tsCode: '600519.SH' } };
const submitButton = () => screen.getByRole('button', { name: '提交对比任务' });
const renderHistory = (first: object, second: object) => {
  detail.mockImplementation(async (runId: string) => ({
    runId,
    ...common,
    ...(runId === 'a' ? first : second),
  }));
  return renderWithProviders(<ComparisonCreateView />, {
    initialEntries: [
      { pathname: '/backtest/comparison/create', state: { sourceRunIds: ['a', 'b'] } },
    ],
  });
};

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  submit.mockResolvedValue({ groupId: 'group', jobId: 'job', status: 'QUEUED' });
});

it('类型关联拒绝把因子参数与均线模板配对', () => {
  expectTypeOf<{
    strategyType: 'MA_CROSS_SINGLE';
    strategyConfig: FactorRankingConfig;
  }>().not.toMatchTypeOf<ComparisonStrategyFields>();
});

it('历史对比保留通用池、自定义策略标的、原权重和均线标的', async () => {
  const { user } = renderHistory(custom, ma);
  await screen.findByDisplayValue('历史任务对比（2 条）');
  expect(screen.getByRole('combobox', { name: '通用股票池标的' })).toBeVisible();
  expect(screen.getByRole('combobox', { name: '策略 1 股票池标的' })).toBeVisible();
  await user.click(submitButton());
  expect(submit).toHaveBeenCalledWith(
    expect.objectContaining({
      universe: 'CUSTOM',
      customUniverseTsCodes: common.customUniverseTsCodes,
      strategies: [
        expect.objectContaining(custom),
        expect.objectContaining({
          strategyType: 'MA_CROSS_SINGLE',
          strategyConfig: expect.objectContaining({ tsCode: '600519.SH' }),
        }),
      ],
    })
  );
});

it('切换到自定义模板后可以独立搜索并选择股票，非 CUSTOM 通用池不提交残留代码', async () => {
  const { user } = renderWithProviders(<ComparisonCreateView />);
  await user.click(screen.getAllByRole('combobox', { name: '策略类型' })[0]);
  await user.click(screen.getByRole('option', { name: '自定义股票池' }));
  expect(submitButton()).toBeDisabled();
  await user.type(screen.getByRole('combobox', { name: '策略 1 股票池标的' }), '平安');
  await user.click(await screen.findByRole('option', { name: /平安银行/ }));
  await user.click(submitButton());
  expect(submit.mock.calls[0][0]).not.toHaveProperty('customUniverseTsCodes');
  expect(submit.mock.calls[0][0].strategies[0]).toMatchObject({
    strategyType: 'CUSTOM_POOL_REBALANCE',
    strategyConfig: { tsCodes: ['000001.SZ'], weightMode: 'EQUAL' },
  });
});

it('旧对比的通用池缺失时要求补选，保持策略标的不变', async () => {
  const comparisonConfig = {
    commonConfig: { ...common, customUniverseTsCodes: null },
    strategies: [custom, { strategyType: 'SCREENING_ROTATION', strategyConfig: { topN: 10 } }],
  };
  const { user } = renderWithProviders(<ComparisonCreateView />, {
    initialEntries: [{ pathname: '/backtest/comparison/create', state: { comparisonConfig } }],
  });
  expect(submitButton()).toBeDisabled();
  await user.type(screen.getByRole('combobox', { name: '通用股票池标的' }), '平安');
  await user.click(await screen.findByRole('option', { name: /平安银行/ }));
  await user.click(submitButton());
  expect(submit.mock.calls[0][0]).toMatchObject({
    customUniverseTsCodes: ['000001.SZ'],
    universe: 'CUSTOM',
  });
  expect(submit.mock.calls[0][0].strategies[0]).toMatchObject(custom);
});

it('历史范围不一致须确认共同范围，不修改策略标的', async () => {
  const { user } = renderHistory(custom, { ...ma, universe: 'ALL_A', customUniverseTsCodes: null });
  await screen.findByDisplayValue('历史任务对比（2 条）');
  expect(submitButton()).toBeDisabled();
  await user.click(screen.getByRole('button', { name: '确认使用通用股票池' }));
  expect(submitButton()).toBeEnabled();
});

it.each([
  [{ strategyType: 'MA_CROSS_SINGLE', strategyConfig: {} }, '请选择均线择时股票'],
  [{ strategyType: 'FACTOR_RANKING', strategyConfig: undefined }, '请选择支持的排序因子'],
  [
    { strategyType: 'FACTOR_RANKING', strategyConfig: { factorName: 'unsupported' } },
    '请选择支持的排序因子',
  ],
  [
    { ...custom, strategyConfig: { ...custom.strategyConfig, customWeights: [] } },
    '自定义权重必须为正',
  ],
  [{ ...custom, strategyConfig: { tsCodes: ['600000.SH'] } }, '策略标的与通用股票池没有交集'],
])('无有效配置阻断错误提交 %s', async (first, reason) => {
  renderHistory(first, ma);
  await screen.findByDisplayValue('历史任务对比（2 条）');
  expect(screen.getByRole('alert')).toHaveTextContent(reason);
  expect(submitButton()).toBeDisabled();
  expect(submit).not.toHaveBeenCalled();
});

it('未知历史模板不回退到默认策略', async () => {
  renderHistory({ strategyType: 'UNKNOWN' }, ma);
  expect(await screen.findByRole('alert')).toHaveTextContent('未支持的策略类型');
  expect(screen.queryByRole('button', { name: '提交对比任务' })).toBeNull();
});
