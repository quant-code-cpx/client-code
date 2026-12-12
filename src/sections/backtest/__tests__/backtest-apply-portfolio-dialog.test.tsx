import { useState } from 'react';
import { screen, waitFor } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';

const mocks = vi.hoisted(() => ({
  applyBacktest: vi.fn(),
  listPortfolios: vi.fn(),
  createApplyBacktestIdempotencyKey: vi.fn(() => 'portfolio-apply-backtest:fixed-key'),
}));

vi.mock('src/api/portfolio', () => mocks);

import { BacktestApplyPortfolioDialog } from '../backtest-apply-portfolio-dialog';

beforeEach(() => vi.clearAllMocks());

describe('BacktestApplyPortfolioDialog', () => {
  beforeEach(() => {
    mocks.listPortfolios.mockResolvedValue([
      {
        id: 'portfolio-1',
        name: '核心组合',
        description: null,
        initialCash: 1_000_000,
        holdingCount: 0,
        createdAt: '2026-08-10T09:00:00.000Z',
        updatedAt: '2026-08-10T09:00:00.000Z',
      },
    ]);
  });

  it('reuses the same idempotency key when retrying the same failed submission', async () => {
    const onClose = vi.fn();
    const onSuccess = vi.fn();
    mocks.applyBacktest.mockRejectedValueOnce(new Error('网络暂时不可用')).mockResolvedValueOnce({
      portfolioId: 'portfolio-1',
      portfolioName: '核心组合',
      backtestRunId: 'run-1',
      mode: 'REPLACE',
      snapshotDate: '20260808',
      changes: [],
      summary: { added: 0, updated: 0, removed: 0, unchanged: 0, totalHoldings: 0 },
    });

    const { user } = renderWithProviders(
      <BacktestApplyPortfolioDialog open runId="run-1" onClose={onClose} onSuccess={onSuccess} />
    );

    const submitButton = await screen.findByRole('button', { name: '确认导入' });
    await waitFor(() => expect(submitButton).toBeEnabled());
    await user.click(submitButton);
    await screen.findByText('网络暂时不可用');
    await user.click(submitButton);

    await waitFor(() => expect(mocks.applyBacktest).toHaveBeenCalledTimes(2));
    const firstRequest = mocks.applyBacktest.mock.calls[0][0];
    const retryRequest = mocks.applyBacktest.mock.calls[1][0];

    expect(firstRequest).toEqual({
      backtestRunId: 'run-1',
      portfolioId: 'portfolio-1',
      mode: 'REPLACE',
      idempotencyKey: 'portfolio-apply-backtest:fixed-key',
    });
    expect(retryRequest.idempotencyKey).toBe(firstRequest.idempotencyKey);
    expect(mocks.createApplyBacktestIdempotencyKey).toHaveBeenCalledTimes(1);
    expect(onSuccess).toHaveBeenCalledWith('portfolio-1', '核心组合');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

function ReopenImport({ capital }: { capital?: number | null }) {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button onClick={() => setOpen(true)}>重新打开</button>
      <BacktestApplyPortfolioDialog
        open={open}
        runId="run-1"
        initialCapital={capital}
        onClose={() => setOpen(false)}
        onSuccess={vi.fn()}
      />
    </>
  );
}

it('重开加载失败不得向上一次的目标替换持仓，重试后仅允许本次目标', async () => {
  mocks.listPortfolios
    .mockResolvedValueOnce([{ id: 'old', name: '旧组合' }])
    .mockRejectedValueOnce(new Error('读取超时'))
    .mockResolvedValueOnce([{ id: 'next', name: '新目标' }]);
  mocks.applyBacktest.mockResolvedValueOnce({ portfolioId: 'next', portfolioName: '新目标' });
  const { user } = renderWithProviders(<ReopenImport />);
  expect(await screen.findByText('旧组合')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '取消' }));
  await user.click(await screen.findByRole('button', { name: '重新打开' }));
  const submit = await screen.findByRole('button', { name: '确认导入' });
  expect(await screen.findByRole('alert')).toHaveTextContent('加载组合列表失败');
  expect(screen.queryByText('旧组合')).not.toBeInTheDocument();
  expect(submit).toBeDisabled();
  submit.click();
  expect(mocks.applyBacktest).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: '重试' }));
  await screen.findByText('新目标');
  await user.click(submit);
  expect(mocks.applyBacktest).toHaveBeenCalledWith(
    expect.objectContaining({ portfolioId: 'next', mode: 'REPLACE' })
  );
});

it.each([
  [321000, '321,000'],
  [null, '待确认'],
] as const)('新建组合金额只读并来自当前回测 %s', async (capital, expected) => {
  mocks.listPortfolios.mockResolvedValueOnce([]);
  const { user } = renderWithProviders(<ReopenImport capital={capital} />);
  await user.click(screen.getByText('新建组合'));
  const cash = screen.getByLabelText('初始资金（元）');
  expect(cash).toHaveAttribute('readonly');
  expect(cash).toHaveValue(expected);
});
