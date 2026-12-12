/** @vitest-environment jsdom */

import { screen } from '@testing-library/react';
import { it, vi, expect, describe } from 'vitest';

import { renderWithProviders } from 'src/test/test-utils';

import { HsgtSummaryCard } from '../hsgt-summary-card';

const mocks = vi.hoisted(() => ({
  fetchHsgtFlow: vi.fn(),
}));

vi.mock('src/api/market', () => mocks);

describe('HsgtSummaryCard', () => {
  it('周末回退到明细日，北向停披且南向单位未确认时不展示推断值', async () => {
    mocks.fetchHsgtFlow.mockResolvedValue({
      tradeDate: '20260418',
      history: [{ tradeDate: '20260417', northMoney: null, southMoney: 53001.97 }],
    });
    renderWithProviders(<HsgtSummaryCard tradeDate="20260418" />);
    expect(await screen.findByText('2026-04-17（最近可用日）')).toBeInTheDocument();
    expect(screen.getByText(/北向日净买入/)).toBeInTheDocument();
    expect(screen.queryByText(/530.02/)).not.toBeInTheDocument();
  });

  it('does not append a unit or calculate a split when a required channel is missing', async () => {
    mocks.fetchHsgtFlow.mockResolvedValue({
      tradeDate: null,
      history: [
        {
          tradeDate: null,
          northMoney: null,
          southMoney: null,
          hgt: null,
          sgt: 200,
          ggtSs: null,
          ggtSz: null,
        },
      ],
    });

    const { container } = renderWithProviders(<HsgtSummaryCard />);

    expect(await screen.findByText('+2.00亿')).toBeInTheDocument();
    expect(screen.getAllByText('—')).toHaveLength(2);
    expect(container).not.toHaveTextContent('-亿');
    expect(container).not.toHaveTextContent('—亿');
    expect(container.textContent).not.toContain('%');
  });
});
