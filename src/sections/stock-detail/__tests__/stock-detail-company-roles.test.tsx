import type { StockDetailOverviewData } from 'src/api/stock';

import { screen } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';

import { StockDetailCompanyTab } from '../stock-detail-company-tab';

vi.mock('src/api/stock', () => ({
  stockDetailApiExtra: { concepts: vi.fn().mockResolvedValue({ concepts: [] }) },
}));

it('按来源单列董事长，不推断法人和总经理', async () => {
  const overview = {
    company: { chairman: '测试董事长', manager: null },
  } as StockDetailOverviewData;
  renderWithProviders(
    <StockDetailCompanyTab tsCode="600519.SH" overview={overview} loading={false} />
  );
  expect(await screen.findByText('董事长')).toBeInTheDocument();
  expect(screen.getAllByText('测试董事长')).toHaveLength(1);
  expect(screen.queryByText('法定代表人')).toBeNull();
  expect(screen.getByText('总经理').nextElementSibling).toHaveTextContent('-');
});
