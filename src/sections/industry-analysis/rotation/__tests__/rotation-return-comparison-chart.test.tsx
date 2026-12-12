import { screen } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';

import { RotationReturnComparisonChart } from '../rotation-return-comparison-chart';

const apiMock = vi.hoisted(() => ({ fetchReturnComparison: vi.fn() }));

vi.mock('src/api/market', () => ({ fetchReturnComparison: apiMock.fetchReturnComparison }));
vi.mock('src/components/chart', () => ({
  Chart: () => <div data-testid="rotation-return-comparison-chart" />,
  useChart: () => ({}),
}));

describe('RotationReturnComparisonChart', () => {
  it('下拉仅给出本次查询覆盖的板块，使用代码选择', async () => {
    apiMock.fetchReturnComparison.mockResolvedValueOnce({
      periods: [20],
      tradeDate: '20260515',
      benchmark: null,
      sectors: [{ name: '锂', tsCode: 'BK-LI', data: [{ periodDays: 20, cumReturn: 2 }] }],
    });
    const { user } = renderWithProviders(<RotationReturnComparisonChart period="1m" />);
    await screen.findByTestId('rotation-return-comparison-chart');
    await user.click(screen.getByRole('combobox', { name: '选择行业' }));
    expect(screen.queryByRole('option', { name: '银行' })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: '锂' }));
    expect(screen.getByText('锂')).toBeInTheDocument();
  });
  it('keeps industry data visible and explicitly marks the missing benchmark', async () => {
    apiMock.fetchReturnComparison.mockResolvedValueOnce({
      periods: [20],
      tradeDate: '20260515',
      benchmark: null,
      sectors: [
        {
          name: '银行',
          data: [{ periodDays: 20, cumReturn: 3.2 }],
        },
      ],
    });

    renderWithProviders(<RotationReturnComparisonChart period="1m" />);

    expect(
      await screen.findByText('后端暂未提供沪深300基准收益，当前仅展示行业收益。')
    ).toBeInTheDocument();
    expect(screen.getByTestId('rotation-return-comparison-chart')).toBeInTheDocument();
  });
});
