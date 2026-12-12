import type { Page, Locator } from '@playwright/test';

import { deferred } from '../src/test/deferred';
import { readSample } from './fixtures/mock-data';
import { test, expect, expectPost } from './fixtures/offline.fixture';

const stock = readSample('stock');
const tsCode = '688525.SH';
const chartPath = '/api/stock/detail/chart';
const url = '/stock/detail?code=' + tsCode;
const overview = stock.detail_overview.data;
const sampleChart = stock.detail_chart.data;
const chart = ({ period, adjustType }: Record<string, unknown>) => ({
  ...sampleChart,
  tsCode,
  period,
  adjustType,
  hasMore: false,
});

test.beforeEach(({ api }) => {
  api.set(chartPath, chart);
  api.set('/api/stock/detail/overview', () => ({
    ...overview,
    basic: {
      ...overview.basic,
      tsCode,
      symbol: '688525',
      name: '样本科技',
      market: '科创板',
      exchange: '上交所',
    },
  }));
  const detail = {
    'money-flow': stock.detail_moneyFlow.data,
    'today-flow': stock.detail_todayFlow.data,
    financials: stock.detail_financials.data,
    shareholders: stock.detail_shareholders.data,
    'financial-statements': stock.detail_financialStatements.data,
    'analysis/technical': stock.detail_technicalIndicators.data,
    'analysis/timing-signals': stock.detail_timingSignals.data,
    'analysis/chip-distribution': stock.detail_chipDistribution.data,
    'analysis/relative-strength': stock.detail_relativeStrength.data,
    'main-money-flow': stock.detail_mainMoneyFlow.data,
    concepts: stock.detail_concepts.data,
  };
  for (const [path, data] of Object.entries(detail))
    api.set('/api/stock/detail/' + path, () => ({ ...data, tsCode }));
  api.set('/api/research-note/stock', () => []);
});

function chartHost(page: Page) {
  return page.getByRole('img', { name: tsCode + ' K 线行情图' });
}

// KLineCharts 为每个绘图区生成多个图层。按实际绘制过像素的大画布纵坐标去重，排除坐标轴和空覆盖层。
async function expectPanes(host: Locator, count: number) {
  await expect(host).toBeVisible();
  await expect(host).toHaveAttribute('aria-busy', 'false');
  await expect
    .poll(() =>
      host.locator('canvas').evaluateAll((canvases) => {
        const positions = new Set<number>();
        for (const node of canvases) {
          const canvas = node as HTMLCanvasElement;
          const rect = canvas.getBoundingClientRect();
          if (rect.width < 200 || rect.height < 60) continue;
          const pixels = canvas
            .getContext('2d')
            ?.getImageData(0, 0, canvas.width, canvas.height).data;
          if (pixels?.some((value, i) => i % 4 === 3 && value > 0))
            positions.add(Math.round(rect.top));
        }
        return positions.size;
      })
    )
    .toBe(count);
}

test('首屏显示报价、资金流和两块有效绘图区，关闭副图后只保留主图', async ({ page }) => {
  const body = await expectPost(page, chartPath, () => page.goto(url));
  expect(body).toMatchObject({ tsCode, period: 'D', adjustType: 'qfq' });
  await expect(page.getByText('样本科技', { exact: true }).first()).toBeVisible();
  for (const label of ['今开', '昨收', '最高', '最低', '总市值', '流通市值', '今日资金流向']) {
    await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
  }
  const host = chartHost(page);
  const sub = page.getByRole('combobox', { name: '副图指标' });
  await expect(sub).toContainText('VOL');
  await expectPanes(host, 2);
  await sub.click();
  await page.getByRole('option', { name: '无', exact: true }).click();
  await expectPanes(host, 1);
  await sub.click();
  await page.getByRole('option', { name: 'VOL' }).click();
  await expectPanes(host, 2);
});

test('延迟响应时保留加载状态，完成后可核对行情表最后一个交易日', async ({ page, api }) => {
  const gate = deferred<void>();
  api.set(chartPath, async (body) => {
    await gate.promise;
    return chart(body);
  });
  const host = chartHost(page);
  try {
    await expectPost(page, chartPath, () => page.goto(url));
    await expect(host).toHaveAttribute('aria-busy', 'true');
  } finally {
    gate.resolve();
  }
  await expectPanes(host, 2);
  await page.getByText(/查看行情数据表/).click();
  const last = page
    .getByRole('table', { name: tsCode + ' 行情数据' })
    .locator('tbody tr')
    .first();
  await expect(last).toContainText('2026-04-17');
  await expect(last).toContainText('11.01');
});

test('空序列展示无行情提示', async ({ page, api }) => {
  api.set(chartPath, (body) => ({ ...chart(body), items: [] }));
  await page.goto(url);
  await expect(page.getByText('当前周期暂无可用行情数据')).toBeVisible();
  await expect(page.getByText(/查看行情数据表/)).toHaveCount(0);
});

test('周期与复权方式切换均发送对应行情请求并重新绘图', async ({ page }) => {
  await page.goto(url);
  const host = chartHost(page);
  await expectPanes(host, 2);
  for (const [name, period] of [
    ['周', 'W'],
    ['月', 'M'],
    ['日', 'D'],
  ]) {
    const button = page.getByRole('button', { name, exact: true });
    const body = await expectPost(page, chartPath, () => button.click());
    expect(body).toMatchObject({ period, tsCode });
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expectPanes(host, 2);
  }
  await page.getByRole('combobox', { name: '复权方式' }).click();
  const body = await expectPost(page, chartPath, () =>
    page.getByRole('option', { name: '后复权' }).click()
  );
  expect(body).toMatchObject({ adjustType: 'hfq', tsCode });
  await expectPanes(host, 2);
});

async function showTab(page: Page, name: string, content: string) {
  await page.getByRole('tab', { name, exact: true }).click();
  await expect(page.getByText(content, { exact: true }).first()).toBeVisible();
}

test('分析子页加载真实指标区块', async ({ page }) => {
  await page.goto(url);
  await showTab(page, '分析', '均线系统');
  await showTab(page, '择时信号', '综合择时评分');
  await showTab(page, '筹码分布', '筹码摘要');
  await showTab(page, '主力资金', '主力资金流向趋势');
  await showTab(page, '相对强弱', '相对强弱对比');
});

test('财务报表与股东明细可切换', async ({ page }) => {
  await page.goto(url);
  await showTab(page, '财务', '关键指标');
  await page.getByRole('tab', { name: '利润表' }).click();
  await expect(page.getByText(/营业收入/).first()).toBeVisible();
  await showTab(page, '公司与股本', '公司简介');
  await showTab(page, '股东', '前十大股东');
});

test('可打开和关闭研究笔记及报告对话框', async ({ page }) => {
  await page.goto(url);
  const body = await expectPost(page, '/api/research-note/stock', () =>
    page.getByRole('button', { name: '我的研究' }).click()
  );
  expect(body).toMatchObject({ tsCode });
  const drawer = page.getByRole('heading', { name: '我的研究 · 样本科技' });
  await expect(drawer).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await page.getByRole('button', { name: '生成研报' }).click();
  const title = page.getByText('生成量化报告', { exact: true });
  await expect(title).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(title).toBeHidden();
});
