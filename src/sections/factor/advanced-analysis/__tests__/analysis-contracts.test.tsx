import { screen } from '@testing-library/react';

import { apiClient } from 'src/api/client';
import { renderWithProviders } from 'src/test/test-utils';
import { famaMacBeth, orthogonalizeFactors } from 'src/api/factor';

import { OptimizationPanel } from '../panels/optimization-panel';
import { OrthogonalizePanel } from '../panels/orthogonalize-panel';

vi.mock('src/api/client', () => ({ apiClient: { post: vi.fn() } }));
vi.mock('src/components/date-picker', () => ({ DatePicker: () => null }));
vi.mock('../panels/optimization/stock-universe-selector', () => ({
  StockUniverseSelector: () => null,
}));
const post = vi.mocked(apiClient.post);
const factorNames = ['momentum', 'value'];
const tradeDate = '20260812';

beforeEach(() => post.mockReset());

it('样本不足的成功响应进入错误分支', async () => {
  post
    .mockResolvedValueOnce({ error: '共同股票数量不足' })
    .mockResolvedValueOnce({ error: '交易日数量不足' });
  await expect(orthogonalizeFactors({ factorNames, tradeDate })).rejects.toThrow(
    '共同股票数量不足'
  );
  await expect(
    famaMacBeth({ factorNames, startDate: '20260811', endDate: tradeDate })
  ).rejects.toThrow('交易日数量不足');
});

it('正交化使用前后各自的矩阵与因子名称', async () => {
  post.mockResolvedValueOnce({
    tradeDate,
    method: 'regression',
    originalCorrelation: {
      factors: factorNames,
      matrix: [
        [1, 0.5],
        [0.5, 1],
      ],
    },
    orthogonalCorrelation: {
      factors: ['momentum', 'value_residual'],
      matrix: [
        [1, 0],
        [0, 1],
      ],
    },
    factorValues: { stockCount: 240, factors: {} },
  });
  const { user } = renderWithProviders(
    <OrthogonalizePanel
      universe=""
      allFactors={[]}
      factors={factorNames}
      onFactorsCommit={vi.fn()}
      onHistorySave={vi.fn()}
      prefillRequest={{ factorNames, tradeDate }}
    />
  );
  await user.click(screen.getByRole('button', { name: '执行正交化' }));
  expect(await screen.findByText(/共同股票 240 只/)).toBeInTheDocument();
  expect(screen.getAllByText('value_residual').length).toBeGreaterThan(0);
  expect(screen.getAllByText('value').length).toBeGreaterThan(0);
});

it('组合优化读取 portfolioMetrics 并阻止上限无法满足满仓的请求', async () => {
  const tsCodes = ['000001.SZ', '600000.SH'];
  post.mockResolvedValueOnce({
    weights: tsCodes.map((tsCode) => ({ tsCode, weight: 0.5 })),
    portfolioMetrics: {
      expectedReturn: 0.12,
      volatility: 0.21,
      sharpe: 0.57,
      diversificationRatio: 1.1,
      effectiveN: 2,
    },
    shrinkageIntensity: 0.15,
    converged: true,
    iterations: 21,
  });
  const { user } = renderWithProviders(
    <OptimizationPanel prefillRequest={{ tsCodes, mode: 'MVO' }} onHistorySave={vi.fn()} />
  );
  await user.click(screen.getByRole('button', { name: '执行优化' }));
  expect(await screen.findByText('12.00%')).toBeInTheDocument();
  expect(screen.getByText('21.00%')).toBeInTheDocument();
  expect(screen.getByText('0.5700')).toBeInTheDocument();
  expect(post.mock.calls[0]).toStrictEqual([
    '/api/factor/optimization',
    { tsCodes, mode: 'MVO', maxWeight: 1, minWeight: 0, lookbackDays: 252, riskAversionLambda: 1 },
  ]);
  await user.clear(screen.getByRole('spinbutton', { name: '单只上限' }));
  expect(screen.getByRole('button', { name: '执行优化' })).toBeDisabled();
});
