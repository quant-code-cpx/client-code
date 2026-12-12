import { screen, fireEvent } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';

import { HoldingEditDialog } from '../holding-edit-dialog';

const holding = {
  id: 'hold-a',
  tsCode: '000001.SZ',
  stockName: '平安银行',
  quantity: 100,
  avgCost: 10,
  currentPrice: 10,
  marketValue: 1000,
  unrealizedPnl: 0,
  pnlPct: 0,
  weight: 1,
  industry: null,
};
it.each(['100.9', '1e3', '0', '-1', ''])('持仓校正拒绝无效输入 %s，不截断数量', async (value) => {
  const onConfirm = vi.fn();
  const { user } = renderWithProviders(
    <HoldingEditDialog
      open
      onClose={vi.fn()}
      submitting={false}
      holding={holding}
      onConfirm={onConfirm}
    />
  );
  fireEvent.change(screen.getByLabelText('持仓数量（股）'), { target: { value } });
  await user.click(screen.getByRole('button', { name: '保存' }));
  expect(screen.getByText('持仓数量必须是正整数')).toBeVisible();
  expect(onConfirm).not.toHaveBeenCalled();
});
it('校正失败保留对话框并显示错误', async () => {
  const onConfirm = vi.fn().mockRejectedValue(new Error('持仓已变更'));
  const { user } = renderWithProviders(
    <HoldingEditDialog
      open
      onClose={vi.fn()}
      submitting={false}
      holding={holding}
      onConfirm={onConfirm}
    />
  );
  await user.click(screen.getByRole('button', { name: '保存' }));
  expect(await screen.findByText('持仓已变更')).toBeVisible();
  expect(onConfirm).toHaveBeenCalledWith({ holdingId: 'hold-a', quantity: 100, avgCost: 10 });
});
