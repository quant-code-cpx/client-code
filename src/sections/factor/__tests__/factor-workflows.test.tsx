import { screen, waitFor } from '@testing-library/react';

import { apiClient } from 'src/api/client';
import { renderWithProviders } from 'src/test/test-utils';

import { FactorBacktestPanel } from '../factor-backtest-panel';
import { ScreeningFunnelPreview } from '../screening/screening-funnel-preview';
import { ScreeningResultKpiStrip } from '../screening/screening-result-kpi-strip';

vi.mock('src/api/client', () => ({ apiClient: { post: vi.fn() } }));
describe('因子任务', () => {
  beforeEach(() => vi.mocked(apiClient.post).mockReset());
  it('排队后等到完成再查询归因，保存使用实际提交快照', async () => {
    const post = vi.mocked(apiClient.post);
    post
      .mockResolvedValueOnce({ runId: 'task1', jobId: 'job1', status: 'QUEUED' })
      .mockResolvedValueOnce({ status: 'RUNNING' })
      .mockResolvedValueOnce({ status: 'COMPLETED' })
      .mockResolvedValueOnce({
        backtestId: 'task1',
        totalReturn: 0.15,
        residualReturn: 0.05,
        residualPct: 33.3,
        factorContributions: [
          {
            factorName: 'roe',
            label: '净资产收益率',
            avgExposure: 0.8,
            returnContribution: 0.1,
            contributionPct: 66.7,
          },
        ],
      })
      .mockResolvedValueOnce({ strategyId: 'strategy1' });
    const { user } = renderWithProviders(
      <FactorBacktestPanel
        params={{ startDate: '20250101', endDate: '20251231' }}
        factorName="roe"
      />
    );
    expect(screen.queryByLabelText('分组数')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '提交回测' }));
    await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
    expect(post.mock.calls[1]).toEqual(['/api/backtests/runs/detail', { runId: 'task1' }]);
    expect(await screen.findByText('净资产收益率', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText('66.7%')).toBeInTheDocument();
    expect(screen.getByText('+10.00%')).toBeInTheDocument();
    expect(post.mock.calls[3]).toEqual(['/api/factor/backtest/attribution', { id: 'task1' }]);
    await user.clear(screen.getByLabelText('选股数 Top N'));
    await user.type(screen.getByLabelText('选股数 Top N'), '10');
    await user.type(screen.getByLabelText('策略名称'), '测试策略');
    await user.click(screen.getByRole('button', { name: '保存为策略' }));
    expect(post).toHaveBeenLastCalledWith(
      '/api/factor/backtest/save-as-strategy',
      expect.objectContaining({ rebalanceDays: 20, topN: 50, name: '测试策略' })
    );
  }, 12000);
  it('漏斗区分单项和累计，命中率采用股票池分母', () => {
    renderWithProviders(
      <>
        <ScreeningResultKpiStrip
          result={{
            tradeDate: '20260901',
            total: 20,
            items: [],
            page: 1,
            pageSize: 50,
            summary: { universeSize: 100, matchedCount: 20, returnedCount: 20, pageCount: 1 },
          }}
        />
        <ScreeningFunnelPreview
          allFactors={[]}
          universeSize={100}
          data={[
            { factorName: 'a', operator: 'gt', passCount: 30, remainingCount: 30 },
            { factorName: 'b', operator: 'lt', passCount: 80, remainingCount: 20 },
          ]}
        />
      </>
    );
    expect(screen.getByText('2026-09-01')).toBeInTheDocument();
    expect(screen.getByText('20.0%')).toBeInTheDocument();
    expect(screen.getByText(/30 → 20.*单项通过 80/)).toBeInTheDocument();
  });
});
