import type { Page, Locator } from '@playwright/test';

import { readSample } from './fixtures/mock-data';
import { waitForTableData } from './helpers/wait-helpers';
import { test, expect, expectPost } from './fixtures/offline.fixture';

import type { OfflineApi } from './fixtures/offline.fixture';

const stock = readSample('stock');
const screener = readSample('screener');
const listPath = '/api/stock/list';
const screenerPath = '/api/stock/screener';
const sample = [
  { tsCode: '600001.SH', name: '上海甲', exchange: 'SSE', peTtm: 18, pb: 1.6, pctChg: 1 },
  { tsCode: '000001.SZ', name: '深圳乙', exchange: 'SZSE', peTtm: 29, pb: 1.7, pctChg: -2 },
  { tsCode: '600002.SH', name: '上海丙', exchange: 'SSE', peTtm: 11, pb: 1.2, pctChg: 0 },
];

function stockList(api: OfflineApi, rows = sample) {
  api.set(listPath, ({ page, pageSize, exchange, sortBy, sortOrder }) => {
    const start = (Number(page) - 1) * Number(pageSize);
    const filtered = rows.filter((row) => !exchange || row.exchange === exchange);
    if (sortBy === 'pctChg')
      filtered.sort((a, b) => (a.pctChg - b.pctChg) * (sortOrder === 'asc' ? 1 : -1));
    return {
      page,
      pageSize,
      total: filtered.length,
      items: filtered.slice(start, start + Number(pageSize)).map((row) => ({
        ...stock.list.data.items[0],
        ...row,
        symbol: row.tsCode.slice(0, 6),
      })),
    };
  });
}

test.beforeEach(({ api }) => {
  stockList(api);
  api.set('/api/stock/industries', () => screener.industries.data);
  api.set('/api/stock/areas', () => screener.areas.data);
  api.set('/api/stock/screener/presets', () => screener.presets.data);
  api.set('/api/stock/screener/strategies/list', () => ({ strategies: [] }));
  api.set('/api/stock/screener/concepts', () => ({ concepts: [] }));
  api.set(screenerPath, ({ maxPeTtm, maxPb, page, pageSize }) => {
    const items = sample
      .filter(
        (row) =>
          (maxPeTtm === undefined || row.peTtm <= Number(maxPeTtm)) &&
          (maxPb === undefined || row.pb <= Number(maxPb))
      )
      .map((row) => ({ ...screener.screener.data.items[0], ...row, dvTtm: 3, totalMv: 2000000 }));
    return { page, pageSize, total: items.length, items };
  });
});

async function expectCodes(links: Locator, codes: string[]) {
  await expect
    .poll(() =>
      links.evaluateAll((nodes) =>
        nodes.map((node) => new URL((node as HTMLAnchorElement).href).searchParams.get('code'))
      )
    )
    .toEqual(codes);
}

async function openStocks(page: Page) {
  await page.goto('/stock');
  await waitForTableData(page);
  return page.getByRole('table', { name: '股票列表' }).locator('tbody a[href^="/stock/detail"]');
}

async function openScreener(page: Page) {
  await openStocks(page);
  await page.getByRole('button', { name: '选股器', exact: true }).click();
  const dialog = page.getByRole('dialog').filter({ hasText: '股票选股器' });
  await expect(dialog).toBeVisible();
  const links = dialog.getByRole('link', { name: '个股详情' });
  await expectCodes(
    links,
    sample.map((row) => row.tsCode)
  );
  return { dialog, links };
}

test('交易所筛选发送 SSE，所有结果均为上交所股票', async ({ page }) => {
  const links = await openStocks(page);
  await expectCodes(links, ['600001.SH', '000001.SZ', '600002.SH']);
  const control = page
    .locator('.MuiFormControl-root')
    .filter({ has: page.getByText('交易所', { exact: true }) });
  await control.getByRole('combobox').click();
  const body = await expectPost(page, listPath, () =>
    page.getByRole('option', { name: '上交所' }).click()
  );
  expect(body).toMatchObject({ exchange: 'SSE', page: 1 });
  await expectCodes(links, ['600001.SH', '600002.SH']);
});

for (const { name, filters, result } of [
  { name: 'PE 上限', filters: { maxPeTtm: 20 }, result: ['600001.SH', '600002.SH'] },
  { name: 'PE 与 PB 同时限制', filters: { maxPeTtm: 20, maxPb: 1.4 }, result: ['600002.SH'] },
  { name: 'PE 上限低于全部样本，显示空状态', filters: { maxPeTtm: 5 }, result: [] },
]) {
  test(name, async ({ page }) => {
    const { dialog, links } = await openScreener(page);
    await dialog.getByText('估值', { exact: true }).click();
    await dialog.getByRole('spinbutton', { name: 'PE TTM上限' }).fill(String(filters.maxPeTtm));
    if (filters.maxPb !== undefined)
      await dialog.getByRole('spinbutton', { name: 'PB上限' }).fill(String(filters.maxPb));
    await page.keyboard.press('Tab');
    const body = await expectPost(page, screenerPath, () =>
      dialog.getByRole('button', { name: '开始选股' }).click()
    );
    expect(body).toMatchObject({ ...filters, page: 1 });
    if (result.length === 0) await expect(dialog.getByText('没有符合全部条件的股票')).toBeVisible();
    await expectCodes(links, result);
  });
}

test('选择预设会填充估值区间并查询', async ({ page }) => {
  const { dialog, links } = await openScreener(page);
  const body = await expectPost(page, screenerPath, () =>
    dialog.getByText('低估值蓝筹', { exact: true }).click()
  );
  expect(body).toMatchObject({ maxPeTtm: 15, maxPb: 2, minDvTtm: 2, minTotalMv: 1000000 });
  await expectCodes(links, ['600002.SH']);
  await dialog.getByText('估值', { exact: true }).click();
  await expect(dialog.getByRole('spinbutton', { name: 'PE TTM上限' })).toHaveValue('15');
});

test('点击涨跌幅发送升序条件并更新顺序', async ({ page }) => {
  const links = await openStocks(page);
  const body = await expectPost(page, listPath, () =>
    page.getByRole('button', { name: /涨跌幅/ }).click()
  );
  expect(body).toMatchObject({ sortBy: 'pctChg', sortOrder: 'asc' });
  await expectCodes(links, ['000001.SZ', '600002.SH', '600001.SH']);
});

test('第二页只显示剩余的股票', async ({ page, api }) => {
  stockList(
    api,
    Array.from({ length: 21 }, (_, index) => ({
      ...sample[0],
      tsCode: String(600001 + index) + '.SH',
    }))
  );
  const links = await openStocks(page);
  await expect(links).toHaveCount(20);
  const body = await expectPost(page, listPath, () =>
    page.getByRole('button', { name: /下一页|next page/i }).click()
  );
  expect(body).toMatchObject({ page: 2, pageSize: 20 });
  await expectCodes(links, ['600021.SH']);
});
