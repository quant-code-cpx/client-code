import { screen, within } from '@testing-library/react';

import { stockDetailApi } from 'src/api/stock';
import { renderWithProviders } from 'src/test/test-utils';

import { StockDetailShareholdersTab } from '../stock-detail-shareholders-tab';

vi.mock('src/api/stock', () => ({ stockDetailApi: { shareholders: vi.fn() } }));

const shareholders = vi.mocked(stockDetailApi.shareholders);
const emptyGroup = { endDate: null, holders: [] };

it('按报告期与股东公告日分别展示，占比和持股变动区分零与空值', async () => {
  const holder = {
    holderName: '股东甲',
    holderType: null,
    holdAmount: null,
    holdRatio: 0,
    holdFloatRatio: 12.5,
    holdChange: 123,
    annDate: '2026-04-15T00:00:00Z',
  };
  shareholders.mockResolvedValueOnce({
    tsCode: '600000.SH',
    top10Holders: { endDate: '2026-03-31T00:00:00Z', holders: [holder] },
    top10FloatHolders: {
      endDate: '2025-12-31T00:00:00Z',
      holders: [
        {
          ...holder,
          holderName: '股东乙',
          holdChange: 0,
          holdRatio: null,
          holdFloatRatio: null,
          annDate: null,
        },
      ],
    },
  });
  renderWithProviders(<StockDetailShareholdersTab tsCode="600000.SH" />);
  const regular = await screen.findByRole('table', { name: '前十大股东' });
  expect(screen.getByText('报告期 2026-03-31')).toBeInTheDocument();
  expect(screen.getByText('报告期 2025-12-31')).toBeInTheDocument();
  expect(
    within(regular)
      .getAllByRole('cell')
      .map((cell) => cell.textContent)
  ).toEqual(['1', '股东甲', '-', '-', '0.00%', '12.50%', '+123', '2026-04-15']);
  const floating = screen.getByRole('table', { name: '前十大流通股东' });
  expect(
    within(floating)
      .getAllByRole('cell')
      .map((cell) => cell.textContent)
  ).toEqual(['1', '股东乙', '-', '-', '-', '-', '0', '-']);
});

it('加载失败后可重试，空的两组股东分别展示空态', async () => {
  shareholders.mockRejectedValueOnce(new Error('网络异常')).mockResolvedValueOnce({
    tsCode: '600000.SH',
    top10Holders: emptyGroup,
    top10FloatHolders: emptyGroup,
  });
  const { user } = renderWithProviders(<StockDetailShareholdersTab tsCode="600000.SH" />);
  await user.click(await screen.findByRole('button', { name: '重试' }));
  expect(await screen.findAllByText('暂无数据')).toHaveLength(2);
});
