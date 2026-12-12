import type { FactorDef } from 'src/api/factor';

import { act, screen } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';

import { FactorLibraryTable } from '../factor-library-table';

vi.mock('src/components/scrollbar', () => ({
  Scrollbar: ({ children }: { children: React.ReactNode }) => children,
}));

it('表格状态直接可读，键盘选择因子时不跳到详情', async () => {
  const factor: FactorDef = {
    id: 'momentum_20d',
    name: 'momentum_20d',
    label: '20 日动量',
    category: 'MOMENTUM',
    sourceType: 'FIELD_REF',
    isBuiltin: true,
    status: 'STALE',
  };
  const onToggleSelect = vi.fn();
  const { user } = renderWithProviders(
    <FactorLibraryTable
      factors={[factor]}
      selectedNames={new Set()}
      precomputingNames={new Set()}
      onToggleSelect={onToggleSelect}
      onToggleSelectAll={vi.fn()}
      onOpenDetail={vi.fn()}
      onEdit={vi.fn()}
      onDelete={vi.fn()}
      onPrecompute={vi.fn()}
    />
  );
  expect(screen.getByText('数据滞后')).toBeVisible();
  expect(screen.getByRole('checkbox', { name: '全选当前页因子' })).toBeInTheDocument();
  const checkbox = screen.getByRole('checkbox', { name: /选择因子 20 日动量/ });
  act(() => checkbox.focus());
  await user.keyboard(' ');
  expect(onToggleSelect).toHaveBeenCalledWith(factor);
});
