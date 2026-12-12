import type { StockListItem } from 'src/api/stock';

import { screen } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';

import { StockTableRow } from '../stock-table-row';

function renderRow() {
  return renderWithProviders(
    <table>
      <tbody>
        <StockTableRow
          row={{ tsCode: '600000.SH', name: '浦发银行' } as StockListItem}
          selected={false}
          visibleColumns={[]}
          onToggleSelect={vi.fn()}
          onAddToWatchlist={vi.fn()}
        />
      </tbody>
    </table>
  );
}

it('复制成功时展示已复制的代码', async () => {
  const { user } = renderRow();
  await user.click(screen.getByRole('button', { name: '复制代码' }));
  expect(await navigator.clipboard.readText()).toBe('600000.SH');
  expect(await screen.findByText('已复制 600000.SH')).toBeVisible();
});

it('剪贴板拒绝写入时提供手动复制提示', async () => {
  const { user } = renderRow();
  vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('denied'));
  await user.click(screen.getByRole('button', { name: '复制代码' }));
  expect(await screen.findByText('复制失败，请手动复制 600000.SH')).toBeVisible();
});
