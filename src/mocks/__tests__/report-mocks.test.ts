import type { Report, ListReportsResult } from 'src/api/report';

import { setupServer } from 'msw/node';

import { normalizeReportDetail } from 'src/api/report-detail';

import { handlers } from '../handlers';
import { createReportHandlers } from '../report-mocks';

const server = setupServer(...handlers);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`http://localhost/api/report/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const payload = await response.json();
  if (!response.ok) throw Object.assign(new Error(payload.message), { status: response.status });
  expect(payload.code).toBe(0);
  return payload.data;
}

it('报告列表的示例 ID 对应现行服务端快照，可经接口适配后进入回测查看器', async () => {
  const { items } = await post<ListReportsResult>('list', {
    type: 'BACKTEST',
    keyword: '选股器',
    statuses: ['COMPLETED'],
  });
  expect(items).toHaveLength(1);
  const report = normalizeReportDetail(await post<Report>('detail', { reportId: items[0].id }));
  expect(report).toMatchObject({
    ...items[0],
    id: 'mock-report-1',
    params: { runId: 'demo-run-1' },
    data: {
      strategy: { name: '示例 · 选股器轮动' },
      metrics: { totalReturn: 0.06 },
      navCurve: [
        { date: '2025-01-02', nav: 1 },
        { date: '2026-08-11', nav: 1.06 },
      ],
      monthlyReturns: [],
    },
  });
});

it('未知 ID 不替换成示例，筛选分支与删除后的详情和列表保持一致', async () => {
  server.use(...createReportHandlers());
  await expect(post<Report>('detail', { reportId: '1' })).rejects.toMatchObject({
    status: 404,
    message: '报告不存在或无权访问',
  });
  await expect(post<ListReportsResult>('list', { type: 'STOCK' })).resolves.toMatchObject({
    total: 0,
    items: [],
  });
  await expect(post<ListReportsResult>('list', { page: 2 })).resolves.toMatchObject({
    total: 1,
    items: [],
  });
  await expect(post('delete', { reportId: 'mock-report-1' })).resolves.toEqual({ deleted: true });
  await expect(post<Report>('detail', { reportId: 'mock-report-1' })).rejects.toMatchObject({
    status: 404,
  });
  await expect(post<ListReportsResult>('list', {})).resolves.toMatchObject({ total: 0, items: [] });
});
