import { useState } from 'react';
import { act, screen, waitFor } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';

import { OptimizationPanel } from '../panels/optimization-panel';

const api = vi.hoisted(() => ({
  getWatchlists: vi.fn(),
  getWatchlistStocks: vi.fn(),
  optimizeFactorPortfolio: vi.fn(),
}));
vi.mock('src/api/watchlist', () => api);
vi.mock('src/api/factor', () => api);

const groupA = ['000001.SZ', '600000.SH'];
const groupB = ['600519.SH', '000858.SZ', '000568.SZ'];
function response(codes: string[]) {
  return { stocks: codes.map((tsCode) => ({ tsCode })) };
}
function pending() {
  let resolve!: (data: ReturnType<typeof response>) => void;
  const promise = new Promise<ReturnType<typeof response>>((r) => {
    resolve = r;
  });
  return { resolve, promise };
}
function Form() {
  const [history, setHistory] = useState(false);
  return (
    <>
      <OptimizationPanel
        prefillRequest={history ? { tsCodes: groupA, mode: 'MVO' } : null}
        onHistorySave={vi.fn()}
      />
      <button type="button" onClick={() => setHistory(true)}>
        回填历史
      </button>
    </>
  );
}
function setup() {
  const view = renderWithProviders(<Form />);
  async function select(name: string) {
    const input = screen.getByRole('combobox', { name: '自选股分组' });
    await waitFor(() => expect(input).not.toHaveAttribute('aria-disabled', 'true'));
    await view.user.click(input);
    await view.user.click(await screen.findByRole('option', { name }));
  }
  return { ...view, select, submit: screen.getByRole('button', { name: '执行优化' }) };
}
beforeEach(() => {
  vi.clearAllMocks();
  api.getWatchlists.mockResolvedValue([
    { id: 1, name: '甲组' },
    { id: 2, name: '乙组' },
  ]);
  api.optimizeFactorPortfolio.mockRejectedValue(new Error('模拟优化失败'));
});
it('切组后晚到的甲组不能覆盖乙组或改变优化请求', async () => {
  const first = pending();
  api.getWatchlistStocks.mockReturnValueOnce(first.promise).mockResolvedValueOnce(response(groupB));
  const { select, user, submit } = setup();
  await select('甲组');
  expect(submit).toBeDisabled();
  await select('乙组');
  await screen.findByText('已导入 3 只股票');
  await act(async () => first.resolve(response(groupA)));
  await user.click(submit);
  expect(api.optimizeFactorPortfolio).toHaveBeenCalledWith(
    expect.objectContaining({ tsCodes: groupB })
  );
});
it('加载中和失败时不发送上一组，重试恢复所选分组', async () => {
  const second = pending();
  api.getWatchlistStocks
    .mockResolvedValueOnce(response(groupA))
    .mockRejectedValueOnce(new Error('乙组加载失败'))
    .mockReturnValueOnce(second.promise);
  const { select, user, submit } = setup();
  await select('甲组');
  await screen.findByText('已导入 2 只股票');
  await select('乙组');
  await screen.findByText('乙组加载失败');
  expect(submit).toBeDisabled();
  await user.click(screen.getByRole('button', { name: '重试' }));
  expect(submit).toBeDisabled();
  expect(api.optimizeFactorPortfolio).not.toHaveBeenCalled();
  await act(async () => second.resolve(response(groupB)));
  await user.click(submit);
  expect(api.optimizeFactorPortfolio).toHaveBeenCalledWith(
    expect.objectContaining({ tsCodes: groupB })
  );
});
it('手动输入与历史回填有独立来源，原分组响应失效', async () => {
  const first = pending();
  api.getWatchlistStocks.mockReturnValueOnce(first.promise);
  const { select, user, submit } = setup();
  await select('甲组');
  await user.click(screen.getByRole('tab', { name: '手动粘贴' }));
  await user.type(screen.getByLabelText('股票代码列表'), groupB.join(','));
  await act(async () => first.resolve(response(groupA)));
  await user.click(submit);
  expect(api.optimizeFactorPortfolio).toHaveBeenLastCalledWith(
    expect.objectContaining({ tsCodes: groupB })
  );
  await user.click(screen.getByText('回填历史'));
  expect(screen.getByLabelText('股票代码列表')).toHaveValue(groupA.join('\n'));
  await user.click(submit);
  expect(api.optimizeFactorPortfolio).toHaveBeenLastCalledWith(
    expect.objectContaining({ tsCodes: groupA })
  );
});
