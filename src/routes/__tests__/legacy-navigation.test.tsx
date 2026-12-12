import { render, screen } from '@testing-library/react';
import { Route, Routes, useLocation, MemoryRouter } from 'react-router-dom';

import { LegacyRedirect } from 'src/routes/sections';

function Target() {
  const { pathname, search, hash } = useLocation();
  return <output>{pathname + search + hash}</output>;
}

it('旧策略对比链接保留策略、日期、窗口和锚点', async () => {
  const filters =
    '?strategyIds=alpha%2Cbeta&startDate=20260801&endDate=20260815&forwardWindow=5#summary';
  render(
    <MemoryRouter initialEntries={['/signal/history/compare' + filters]}>
      <Routes>
        <Route
          path="/signal/history/compare"
          element={<LegacyRedirect to="/strategy/signal/history/compare" />}
        />
        <Route path="/strategy/signal/history/compare" element={<Target />} />
      </Routes>
    </MemoryRouter>
  );
  expect(await screen.findByRole('status')).toHaveTextContent(
    '/strategy/signal/history/compare' + filters
  );
});
