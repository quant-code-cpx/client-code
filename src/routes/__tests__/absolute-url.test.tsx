import type { ReactNode } from 'react';

import { MemoryRouter } from 'react-router';
import { renderHook } from '@testing-library/react';

import { useAbsoluteUrl } from '../hooks/use-absolute-url';

it.each(['/', '/client-code/', '/client-code'])('在 %s 部署时生成可重开的链接', (basename) => {
  const base = basename === '/' ? '/' : '/client-code/';
  const { result } = renderHook(() => useAbsoluteUrl(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <MemoryRouter basename={basename} initialEntries={[base]}>
        {children}
      </MemoryRouter>
    ),
  });
  for (const path of [
    '/research/report/1',
    '/knowledge/personal-finance/money-income-wealth?q=1#net-worth',
  ]) {
    expect(result.current(path)).toBe(window.location.origin + base + path.slice(1));
  }
});
