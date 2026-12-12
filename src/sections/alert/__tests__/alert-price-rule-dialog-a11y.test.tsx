import { screen } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';

import { AlertPriceRuleDialog } from '../alert-price-rule-dialog';

vi.mock('src/api/watchlist', () => ({ getWatchlists: vi.fn().mockResolvedValue([]) }));
vi.mock('src/api/portfolio', () => ({ listPortfolios: vi.fn().mockResolvedValue([]) }));

it('切换来源后各下拉框均绑定可见标签，ID 不重复', async () => {
  const { user } = renderWithProviders(
    <AlertPriceRuleDialog open rule={null} onClose={vi.fn()} onSaved={vi.fn()} />
  );
  const rule = screen.getByRole('combobox', { name: '规则类型' });
  await user.click(screen.getByRole('button', { name: '自选股组' }));
  const group = screen.getByRole('combobox', { name: /自选股组/ });
  await user.click(screen.getByRole('button', { name: '组合持仓' }));
  const portfolio = screen.getByRole('combobox', { name: /组合/ });
  expect(
    new Set([rule, group, portfolio].map((field) => field.getAttribute('aria-labelledby'))).size
  ).toBe(3);
});
