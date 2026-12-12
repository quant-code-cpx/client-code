import { screen } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';
import { updateStock, updateWatchlist } from 'src/api/watchlist';

import { WatchlistEditDialog } from '../watchlist-edit-dialog';
import { WatchlistEditStockDialog } from '../watchlist-edit-stock-dialog';

vi.mock('src/api/watchlist', () => ({ updateWatchlist: vi.fn(), updateStock: vi.fn() }));

it('清空自选组描述与股票目标价、备注时显式写入 null', async () => {
  const attrs = { open: true, onClose: vi.fn(), onSuccess: vi.fn() };
  const group = renderWithProviders(
    <WatchlistEditDialog
      {...attrs}
      watchlist={{
        id: 1,
        name: '测试',
        description: '原描述',
        isDefault: false,
        sortOrder: 1,
        createdAt: '',
        updatedAt: '',
      }}
    />
  );
  await group.user.clear(screen.getByLabelText('描述'));
  await group.user.click(screen.getByText('保存'));
  expect(updateWatchlist).toHaveBeenCalledWith(expect.objectContaining({ description: null }));
  group.unmount();
  const { user } = renderWithProviders(
    <WatchlistEditStockDialog
      {...attrs}
      watchlistId={1}
      stock={{
        id: 2,
        tsCode: '600519.SH',
        notes: '原备注',
        targetPrice: 50,
        tags: [],
        sortOrder: 1,
        addedAt: '',
        updatedAt: '',
        quote: null,
      }}
    />
  );
  await user.clear(screen.getByLabelText('备注'));
  await user.clear(screen.getByLabelText('目标价'));
  await user.click(screen.getByText('保存'));
  expect(updateStock).toHaveBeenCalledWith(
    expect.objectContaining({ notes: null, targetPrice: null })
  );
});
