import { useState } from 'react';
import { act, screen, waitFor, fireEvent } from '@testing-library/react';

import { deferred } from 'src/test/deferred';
import { renderWithProviders } from 'src/test/test-utils';

import { StockWatchlistBatchDialog } from '../stock-watchlist-batch-dialog';

const api = vi.hoisted(() => ({ getWatchlists: vi.fn(), batchAddStocks: vi.fn() }));
vi.mock('src/api/watchlist', () => api);
const groups = [
  { id: 4, name: '甲组', isDefault: false },
  { id: 5, name: '乙组', isDefault: true },
];
const codes = Array.from({ length: 51 }, (_, i) => `600${String(i).padStart(3, '0')}.SH`);
const callbacks = { onClose: vi.fn(), onSuccess: vi.fn() };

beforeEach(() => {
  vi.clearAllMocks();
  api.getWatchlists.mockResolvedValue(groups);
  api.batchAddStocks.mockResolvedValue({ added: 49, skipped: 1 });
});
it('按唯一代码计数，51 只禁止加入，50 只允许正常提交', async () => {
  const oversized = renderWithProviders(
    <StockWatchlistBatchDialog open tsCodes={codes} {...callbacks} />
  );
  expect(await screen.findByText(/每次最多加入 50/)).toBeInTheDocument();
  const blocked = screen.getByText('确认加入');
  expect(blocked).toBeDisabled();
  fireEvent.click(blocked);
  expect(api.batchAddStocks).not.toHaveBeenCalled();
  oversized.unmount();
  const { user } = renderWithProviders(
    <StockWatchlistBatchDialog open tsCodes={[codes[0], ...codes.slice(0, 50)]} {...callbacks} />
  );
  await screen.findByText(/乙组/);
  await user.click(screen.getByText('确认加入'));
  expect(api.batchAddStocks).toHaveBeenCalledWith({
    watchlistId: 5,
    stocks: codes.slice(0, 50).map((tsCode) => ({ tsCode })),
  });
  expect(callbacks.onSuccess).toHaveBeenCalledWith(49, 1);
  expect(callbacks.onClose).not.toHaveBeenCalled();
  expect(await screen.findByText('关闭')).toBeInTheDocument();
});
it('提交中锁定分组与关闭操作，成功仅回调一次', async () => {
  const pending = deferred<{ added: number; skipped: number }>();
  api.batchAddStocks.mockReturnValueOnce(pending.promise);
  const { user } = renderWithProviders(
    <StockWatchlistBatchDialog open closeOnSuccess tsCodes={[codes[0]]} {...callbacks} />
  );
  await screen.findByText(/乙组/);
  await user.click(screen.getByText('确认加入'));
  await user.keyboard('{Escape}');
  const backdrop = screen.getByRole('dialog').parentElement!;
  fireEvent.mouseDown(backdrop);
  fireEvent.click(backdrop);
  expect(screen.getByText('取消')).toBeDisabled();
  expect(screen.getByRole('combobox', { name: '目标自选股' })).toHaveAttribute(
    'aria-disabled',
    'true'
  );
  expect(callbacks.onClose).not.toHaveBeenCalled();
  await act(async () => pending.resolve({ added: 1, skipped: 0 }));
  expect(callbacks.onSuccess).toHaveBeenCalledWith(1, 0);
  expect(callbacks.onClose).toHaveBeenCalledOnce();
});
it('刷新背景数据不改变已打开目标，重新打开失败后不能沿用失效分组', async () => {
  function Form() {
    const [open, setOpen] = useState(true);
    const [index, setIndex] = useState(0);
    return (
      <>
        <button type="button" onClick={() => setIndex(1)}>
          刷新
        </button>
        <button type="button" onClick={() => setOpen(true)}>
          打开
        </button>
        <StockWatchlistBatchDialog
          open={open}
          closeOnSuccess
          tsCodes={[codes[index]]}
          onSuccess={callbacks.onSuccess}
          onClose={() => setOpen(false)}
        />
      </>
    );
  }
  api.getWatchlists
    .mockResolvedValueOnce(groups)
    .mockRejectedValueOnce(new Error('分组异常'))
    .mockResolvedValueOnce([{ id: 7, name: '丙组' }]);
  const { user } = renderWithProviders(<Form />);
  await screen.findByText(/乙组/);
  fireEvent.click(screen.getByText('刷新'));
  await user.click(screen.getByText('确认加入'));
  expect(api.batchAddStocks).toHaveBeenCalledWith({
    watchlistId: 5,
    stocks: [{ tsCode: codes[0] }],
  });
  await user.click(screen.getByText('打开'));
  await screen.findByText('分组异常');
  expect(screen.getByText('确认加入')).toBeDisabled();
  await user.click(screen.getByText('重试'));
  await waitFor(() => expect(screen.getByText('确认加入')).toBeEnabled());
  await user.click(screen.getByText('确认加入'));
  expect(api.batchAddStocks).toHaveBeenLastCalledWith({
    watchlistId: 7,
    stocks: [{ tsCode: codes[1] }],
  });
});
