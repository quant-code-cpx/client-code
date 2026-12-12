import { Route, Routes } from 'react-router';
import { screen } from '@testing-library/react';

import { getStrategyDetail } from 'src/api/strategy';
import { renderWithProviders } from 'src/test/test-utils';

import { StrategyDetailView } from '../view/strategy-detail-view';

vi.mock('src/api/strategy', () => ({ getStrategyDetail: vi.fn() }));
vi.mock('src/layouts/dashboard', () => ({
  DashboardContent: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));

it('详情读取失败提供重试入口，已删除策略可返回列表', async () => {
  vi.mocked(getStrategyDetail)
    .mockRejectedValueOnce(new Error('连接失败'))
    .mockResolvedValueOnce(null);
  const { user } = renderWithProviders(
    <Routes>
      <Route path="/strategy/:id" element={<StrategyDetailView />} />
      <Route path="/strategy" element={<div>策略列表页</div>} />
    </Routes>,
    { initialEntries: ['/strategy/a'] }
  );
  expect(await screen.findByRole('heading', { level: 1, name: '策略详情加载失败' })).toBeVisible();
  expect(screen.getByRole('alert')).toHaveTextContent('连接失败');
  await user.click(screen.getByRole('button', { name: '重试' }));
  expect(
    await screen.findByRole('heading', { level: 1, name: '策略不存在或已被删除' })
  ).toBeVisible();
  expect(getStrategyDetail).toHaveBeenCalledTimes(2);
  expect(getStrategyDetail).toHaveBeenLastCalledWith({ id: 'a' }, expect.any(AbortSignal));
  await user.click(screen.getByRole('button', { name: '返回策略列表' }));
  expect(await screen.findByText('策略列表页')).toBeVisible();
});
