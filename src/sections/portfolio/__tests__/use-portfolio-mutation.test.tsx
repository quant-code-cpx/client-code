import type { ReactNode } from 'react';

import { renderHook } from '@testing-library/react';

import { usePortfolioMutation, PortfolioMutationContext } from '../use-portfolio-mutation';

it('组合同一笔请求跨页签复用未决键，区分不同命令和已完成的新交易', async () => {
  const pending = new WeakMap<object, Map<string, string>>();
  function wrapper({ children }: { children: ReactNode }) {
    return (
      <PortfolioMutationContext.Provider value={pending}>
        {children}
      </PortfolioMutationContext.Provider>
    );
  }
  const issue = vi.fn().mockRejectedValueOnce(new Error('回执丢失')).mockResolvedValue({});
  const other = vi.fn().mockResolvedValue({});
  let n = 0;
  const next = () => String(++n);
  const first = renderHook(usePortfolioMutation, { wrapper });
  await expect(first.result.current({ amount: 10 }, next, issue)).rejects.toThrow('回执丢失');
  first.unmount();
  const second = renderHook(usePortfolioMutation, { wrapper });
  await second.result.current({ amount: 10 }, next, other);
  await second.result.current({ amount: 20 }, next, issue);
  await second.result.current({ amount: 10 }, next, issue);
  await second.result.current({ amount: 10 }, next, issue);
  expect(issue.mock.calls.map(([data]) => data.idempotencyKey)).toEqual(['1', '3', '1', '4']);
  expect(other.mock.calls[0][0].idempotencyKey).toBe('2');
});
