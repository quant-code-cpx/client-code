import { screen } from '@testing-library/react';

import { factorApi } from 'src/api/factor';
import { renderWithProviders } from 'src/test/test-utils';
import { createAuthenticatedContext } from 'src/test/factories/auth-context';

import { FactorAdvancedAnalysisView } from '../factor-advanced-analysis-view';

vi.mock('src/api/factor', () => ({ factorApi: { library: vi.fn() } }));
vi.mock('../advanced-analysis/panels/orthogonalize-panel', () => ({
  OrthogonalizePanel: () => null,
}));
vi.mock('../advanced-analysis/panels/fama-macbeth-panel', () => ({ FamaMacBethPanel: () => null }));
vi.mock('../advanced-analysis/panels/optimization-panel', () => ({
  OptimizationPanel: () => null,
}));

it('因子库错误可以单独重试，原有因子参数保持不变，只有成功空集显示空态', async () => {
  vi.mocked(factorApi.library)
    .mockRejectedValueOnce(new Error('网络断开'))
    .mockResolvedValueOnce({ categories: [] });
  const { user } = renderWithProviders(<FactorAdvancedAnalysisView />, {
    authContext: createAuthenticatedContext(),
    initialEntries: ['/factor/advanced-analysis?factors=pe_ttm'],
  });
  expect(await screen.findByText(/因子库加载失败/)).toHaveTextContent('网络断开');
  expect(screen.queryByText('因子库暂无可选因子')).not.toBeInTheDocument();
  expect(screen.getByText('pe_ttm')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '重试因子库' }));
  await screen.findByText('因子库暂无可选因子');
  expect(screen.getByText('pe_ttm')).toBeInTheDocument();
  expect(factorApi.library).toHaveBeenCalledTimes(2);
});
