import type { Page, Locator } from '@playwright/test';

import { readSample } from './fixtures/mock-data';
import {
  test,
  seed,
  expect,
  unrelated,
  expectPost,
  withCleanup,
} from './fixtures/portfolio.fixture';

async function createAndOpen(page: Page, name: string, created: Set<string>) {
  await page.goto('/portfolio');
  await expect(page.getByText(unrelated.name, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '新建组合', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: /组合名称/ }).fill(name);
  await dialog.getByRole('spinbutton', { name: '初始资金' }).fill('250000');
  const body = await expectPost(page, '/api/portfolio/create', () =>
    dialog.getByRole('button', { name: '创建' }).click()
  );
  expect(body).toEqual({ name, initialCash: 250000 });
  const link = page.getByRole('link', { name: '查看投资组合 ' + name + ' 的详情' });
  await expect(link).toBeVisible();
  expect(created.size).toBe(1);
  const [portfolioId] = created;
  await expect(link).toHaveAttribute('href', '/portfolio/' + portfolioId);
  const query = await expectPost(page, '/api/portfolio/detail', () => link.click());
  expect(query).toEqual({ portfolioId });
  await expect(page.getByText('暂无持仓数据')).toBeVisible();
  return portfolioId;
}

test('新建后从列表进入空组合，结束时自动清理', async ({ page, portfolio }) => {
  await createAndOpen(page, portfolio.name, portfolio.created);
  await expect(page.getByText(portfolio.name, { exact: true })).toBeVisible();
});

test('从详情删除自己创建的组合，保留同名前缀的样本', async ({ page, portfolio }) => {
  const portfolioId = await createAndOpen(page, portfolio.name, portfolio.created);
  await page.getByRole('button', { name: '删除组合' }).click();
  const body = await expectPost(page, '/api/portfolio/delete', () =>
    page.getByRole('button', { name: '确认删除' }).click()
  );
  expect(body).toEqual({ portfolioId });
  await expect(page.getByText(unrelated.name, { exact: true })).toBeVisible();
  await expect(page.getByText(portfolio.name, { exact: true })).toHaveCount(0);
  expect(portfolio.created.size).toBe(0);
});

test('并发用例中途异常时也各自清理，清理失败指出对应 ID 并继续尝试', async () => {
  const records = new Set([unrelated.id]);
  const outcomes = await Promise.allSettled(
    ['first', 'second'].map((id) =>
      withCleanup(
        async ({ portfolioId }) => ({ success: records.delete(portfolioId) }),
        async (created) => {
          records.add(id);
          created.add(id);
          if (id === 'first') throw new Error('模拟创建后中断');
        }
      )
    )
  );
  expect(outcomes.map((item) => item.status)).toEqual(['rejected', 'fulfilled']);
  expect([...records]).toEqual([unrelated.id]);
  const attempts: string[] = [];
  await expect(
    withCleanup(
      async ({ portfolioId }) => {
        attempts.push(portfolioId);
        if (portfolioId === 'a') throw new Error('模拟异常');
        return { success: false };
      },
      async (created) => {
        created.add('a');
        created.add('b');
      }
    )
  ).rejects.toThrow(/清理失败.*a.*模拟异常.*b.*删除未成功/);
  expect(attempts).toEqual(['a', 'b']);
});

async function fillHolding(dialog: Locator, quantity: number, cost: number) {
  await dialog.getByRole('spinbutton', { name: /持仓数量/ }).fill(String(quantity));
  await dialog.getByRole('spinbutton', { name: /平均成本/ }).fill(String(cost));
}

test('持仓校正依次新增、编辑和移除，列表仅在写入后改变', async ({ page, api, portfolio }) => {
  const portfolioId = await createAndOpen(page, portfolio.name, portfolio.created);
  const stock = readSample('stock').search.data[0];
  const holdingId = 'current-holding';
  const holdings: typeof seed.detail.data.holdings = [];
  const original = api.get('/api/portfolio/detail')!;
  api.set('/api/portfolio/detail', (body) => ({ ...(original(body) as object), holdings }));
  api.set('/api/stock/search', () => [stock]);
  api.set('/api/portfolio/holding/add', ({ quantity, avgCost, tsCode }) => {
    const row = {
      ...seed.detail.data.holdings[0],
      id: holdingId,
      tsCode: String(tsCode),
      stockName: stock.name,
      quantity: Number(quantity),
      avgCost: Number(avgCost),
    };
    holdings.push(row);
    return row;
  });
  api.set('/api/portfolio/holding/update', ({ quantity, avgCost }) => {
    Object.assign(holdings[0], { quantity: Number(quantity), avgCost: Number(avgCost) });
    return holdings[0];
  });
  api.set('/api/portfolio/holding/remove', () => {
    holdings.pop();
    return { success: true };
  });
  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: '持仓校正' }).click();
  await dialog.getByRole('combobox', { name: /搜索股票/ }).fill(stock.symbol);
  await page.getByRole('option', { name: /平安银行/ }).click();
  await fillHolding(dialog, 100, 12);
  const added = await expectPost(page, '/api/portfolio/holding/add', () =>
    dialog.getByRole('button', { name: '添加' }).click()
  );
  expect(added).toMatchObject({ portfolioId, tsCode: stock.tsCode, quantity: 100, avgCost: 12 });
  const row = page.getByRole('row').filter({ hasText: stock.name });
  await expect(row).toContainText('100');
  await row.getByRole('button', { name: '编辑' }).click();
  await fillHolding(dialog, 250, 13.5);
  const edited = await expectPost(page, '/api/portfolio/holding/update', () =>
    dialog.getByRole('button', { name: '保存' }).click()
  );
  expect(edited).toMatchObject({ holdingId, quantity: 250, avgCost: 13.5 });
  await expect(row).toContainText('250');
  await expect(row).toContainText('13.5');
  await row.getByRole('button', { name: '删除' }).click();
  const removed = await expectPost(page, '/api/portfolio/holding/remove', () =>
    dialog.getByRole('button', { name: '删除' }).click()
  );
  expect(removed).toMatchObject({ holdingId });
  await expect(page.getByText('暂无持仓数据')).toBeVisible();
  await expect(row).toHaveCount(0);
});

test('风险分析展示对应组合的行业分布和集中度', async ({ page, api, portfolio }) => {
  const portfolioId = unrelated.id;
  api.set('/api/portfolio/risk/industry', () => seed.riskIndustry.data);
  api.set('/api/portfolio/risk/position', () => seed.riskPosition.data);
  api.set('/api/portfolio/risk/market-cap', () => seed.riskMarketCap.data);
  api.set('/api/portfolio/risk/beta', () => seed.riskBeta.data);
  await page.goto('/portfolio/' + portfolioId);
  const query = await expectPost(page, '/api/portfolio/risk/industry', () =>
    page.getByRole('tab', { name: '风险分析' }).click()
  );
  expect(query).toEqual({ portfolioId });
  await expect(page.getByText('行业分布', { exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: '食品饮料' })).toBeVisible();
  await expect(page.getByText('仓位集中度', { exact: true })).toBeVisible();
  await expect(page.getByText('0.5258', { exact: true })).toBeVisible();
  expect(portfolio.created.size).toBe(0);
});

test('单只持仓上限 30% 提交 0.3 并执行同一组合的风控检查', async ({ page, api, portfolio }) => {
  const portfolioId = await createAndOpen(page, portfolio.name, portfolio.created);
  const rules: Record<string, unknown>[] = [];
  api.set('/api/portfolio/rule/list', () => rules);
  api.set('/api/portfolio/rule/upsert', (body) => {
    rules.push({ ...body, id: 'rule' });
    return rules[0];
  });
  api.set('/api/portfolio/risk/check', () => ({
    portfolioId,
    violations: [],
    checkedAt: '2026-04-18T06:00:00Z',
  }));
  api.set('/api/portfolio/risk/violations', () => []);
  await page.getByRole('tab', { name: '风控规则' }).click();
  await expect(page.getByText('暂无风控规则')).toBeVisible();
  await page.getByRole('button', { name: '新增规则' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('spinbutton', { name: /阈值/ }).fill('30');
  const rule = await expectPost(page, '/api/portfolio/rule/upsert', () =>
    dialog.getByRole('button', { name: '创建' }).click()
  );
  expect(rule).toMatchObject({
    portfolioId,
    ruleType: 'MAX_SINGLE_POSITION',
    threshold: 0.3,
    isEnabled: true,
  });
  await expect(page.getByRole('cell', { name: '30%' })).toBeVisible();
  const query = await expectPost(page, '/api/portfolio/risk/check', () =>
    page.getByRole('button', { name: '执行风控检查' }).click()
  );
  expect(query).toEqual({ portfolioId });
  await expect(page.getByText('所有风控规则均通过，无违规项。')).toBeVisible();
});
