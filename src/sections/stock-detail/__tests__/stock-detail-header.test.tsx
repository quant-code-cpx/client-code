import type { StockDetailOverviewData } from 'src/api/stock';

import { screen } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';

import { StockDetailHeader } from '../stock-detail-header';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
}));

vi.mock('react-router-dom', async (importOriginal) => {
  // eslint-disable-next-line @typescript-eslint/consistent-type-imports
  const actual = await importOriginal<typeof import('react-router-dom')>();
  return { ...actual, useNavigate: () => mocks.navigate };
});

vi.mock('../realtime-quote-badge', () => ({
  RealtimeQuoteBadge: () => null,
}));

describe('StockDetailHeader', () => {
  it.each([
    [null, null, '最新交易日：— / 估值日期：— / 上市日期：2001-08-27'],
    [null, '20260716', '最新交易日：— / 估值日期：2026-07-16 / 上市日期：2001-08-27'],
    [
      '20260717',
      '20260716',
      '最新交易日：2026-07-17 / 估值日期：2026-07-16 / 上市日期：2001-08-27',
    ],
  ] as const)('独立展示行情 %s 和估值 %s，上市日不回填行情', (tradeDate, valuation, label) => {
    const overview = {
      quoteStatus: tradeDate ? 'LIVE' : 'MISSING',
      latestTradeDate: tradeDate,
      basic: { listDate: '20010827' },
      latestQuote: tradeDate ? { tradeDate, close: 12 } : null,
      latestValuation: valuation ? { tradeDate: valuation } : null,
    } as StockDetailOverviewData;
    renderWithProviders(
      <StockDetailHeader tsCode="600519.SH" overview={overview} loading={false} />
    );
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('返回触发浏览器后退，以回到详情页来源', async () => {
    mocks.navigate.mockClear();
    const view = renderWithProviders(
      <StockDetailHeader tsCode="600519.SH" overview={null} loading={false} />,
      { initialEntries: ['/stock/detail?code=600519.SH&tab=analysis'] }
    );

    await view.user.click(screen.getByRole('button', { name: '返回上一层' }));

    expect(mocks.navigate).toHaveBeenCalledWith(-1);
  });
});
