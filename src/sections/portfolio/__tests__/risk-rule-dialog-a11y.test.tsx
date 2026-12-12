import { screen } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';

import { RiskRuleUpsertDialog } from '../risk-rule-upsert-dialog';

it('风控规则类型可按页面标签定位，两份表单的标签标识独立', () => {
  const dialog = (
    <RiskRuleUpsertDialog
      open
      portfolioId="portfolio1"
      rule={null}
      submitting={false}
      onClose={vi.fn()}
      onConfirm={vi.fn()}
    />
  );
  renderWithProviders(
    <>
      {dialog}
      {dialog}
    </>
  );
  expect(screen.getByRole('combobox', { name: '规则类型' })).toBeInTheDocument();
  const ids = screen
    .getAllByRole('combobox', { hidden: true })
    .map((field) => field.getAttribute('aria-labelledby'));
  expect(ids).toHaveLength(2);
  expect(new Set(ids).size).toBe(2);
});
