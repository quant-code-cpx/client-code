/** @vitest-environment jsdom */

import { useLocation } from 'react-router';
import { it, expect, describe } from 'vitest';
import { screen } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';

import { DashboardQuickNav } from '../dashboard-quick-nav';

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}</output>;
}

describe('DashboardQuickNav', () => {
  it('常用入口保留自选股和回测工作台，更多菜单支持键盘导航', async () => {
    const { user } = renderWithProviders(<DashboardQuickNav />);
    expect(screen.getByRole('link', { name: '前往回测工作台' })).toHaveAttribute(
      'href',
      '/backtest'
    );
    expect(screen.queryByText('研究笔记')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '更多' }));
    expect(await screen.findByRole('menuitem', { name: '研究笔记' })).toHaveAttribute(
      'href',
      '/research/notes'
    );
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: '更多' })).toHaveAttribute('aria-expanded', 'false');
  });
  it('exposes each quick-navigation card as a keyboard-operable link', async () => {
    const { user } = renderWithProviders(
      <>
        <DashboardQuickNav />
        <LocationProbe />
      </>
    );
    const link = screen.getByRole('link', { name: '前往自选股' });

    await user.tab();
    expect(link).toHaveFocus();

    await user.keyboard('{Enter}');

    expect(screen.getByTestId('location')).toHaveTextContent('/research/watchlist');
  });
});
