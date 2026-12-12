/// <reference types="vite/client" />

import { randomUUID } from 'node:crypto';

import { readSample } from './mock-data';
import { expect, test as base } from './offline.fixture';

import type { deletePortfolio, PortfolioListItem } from '../../src/api/portfolio';

export const seed = readSample('portfolio');
export const unrelated = {
  ...seed.list.data[0],
  name: '[E2E] 保留样本',
  kind: 'PAPER',
  executionMode: 'RESEARCH_ONLY',
  liveTradingSupported: false,
} satisfies PortfolioListItem;

type Delete = (query: Parameters<typeof deletePortfolio>[0]) => Promise<{ success: boolean }>;

export async function withCleanup(remove: Delete, use: (ids: Set<string>) => Promise<void>) {
  const ids = new Set<string>();
  let testFailure: { error: unknown } | undefined;
  try {
    await use(ids);
  } catch (error) {
    testFailure = { error };
  }

  const failures: string[] = [];
  for (const portfolioId of ids) {
    try {
      const result = await remove({ portfolioId });
      if (!result.success) failures.push(portfolioId + ' 删除未成功');
    } catch (error) {
      failures.push(portfolioId + ' ' + String(error));
    }
  }
  if (failures.length) {
    const reason = testFailure ? '，用例异常 ' + String(testFailure.error) : '';
    throw new Error('测试组合清理失败 ' + failures.join('，') + reason);
  }
  if (testFailure) throw testFailure.error;
}

type PortfolioFixture = { name: string; created: Set<string> };

export const test = base.extend<{ portfolio: PortfolioFixture }>({
  portfolio: async ({ api }, use) => {
    const records = new Map<string, PortfolioListItem>([[unrelated.id, unrelated]]);
    const remove: Delete = async ({ portfolioId }) => ({
      success: portfolioId !== unrelated.id && records.delete(portfolioId),
    });
    await withCleanup(remove, async (created) => {
      api.set('/api/portfolio/list', () => [...records.values()]);
      api.set('/api/portfolio/create', ({ name, initialCash }) => {
        const record: PortfolioListItem = {
          ...unrelated,
          id: randomUUID(),
          name: String(name),
          initialCash: Number(initialCash),
          description: null,
          holdingCount: 0,
        };
        records.set(record.id, record);
        created.add(record.id);
        return record;
      });
      api.set('/api/portfolio/delete', async ({ portfolioId }) => {
        if (typeof portfolioId !== 'string' || !created.has(portfolioId))
          throw new Error('拒绝删除非本次创建的组合');
        const result = await remove({ portfolioId });
        if (result.success) created.delete(portfolioId);
        return result;
      });
      api.set('/api/portfolio/detail', ({ portfolioId }) => {
        const portfolio = records.get(String(portfolioId));
        if (!portfolio) throw new Error('未找到测试组合 ' + String(portfolioId));
        return {
          ...seed.detail.data,
          portfolio,
          holdings: portfolio.id === unrelated.id ? seed.detail.data.holdings : [],
        };
      });
      api.set('/api/portfolio/pnl/today', () => seed.pnlToday.data);
      await use({ name: '[E2E] ' + randomUUID().slice(0, 8), created });
    });
    expect([...records.keys()]).toEqual([unrelated.id]);
  },
});

export { expect, expectPost } from './offline.fixture';
