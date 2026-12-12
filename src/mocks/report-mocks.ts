import type { ReportListItem, ListReportsParams } from 'src/api/report';

import { http, HttpResponse } from 'msw';

import reportData from './data/report.json';
import { runDetailMock } from './data/detail-mocks';

// 只为已有演示回测提供一份报告，不能将任意 ID 解析为同一份数据。
const run = runDetailMock;
const sample = {
  id: 'mock-report-1',
  type: 'BACKTEST',
  title: `${run.name}回测报告`,
  status: 'COMPLETED',
  format: 'JSON',
  fileSize: null,
  createdAt: run.createdAt,
  completedAt: run.completedAt,
} satisfies ReportListItem;

const sampleDetail = {
  ...sample,
  userId: 1,
  filePath: null,
  errorMessage: null,
  params: { runId: run.runId },
  data: {
    strategy: {
      name: run.name,
      params: run.strategyConfig,
      startDate: run.startDate,
      endDate: run.endDate,
      benchmark: run.benchmarkTsCode,
      initialCapital: run.initialCapital,
    },
    metrics: run.summary,
    // 模拟回测仅提供区间收益，可还原净值首尾两点，无逐日明细。
    navCurve: {
      dates: [run.startDate, run.endDate],
      navValues: [1, 1 + run.summary.totalReturn],
      benchmarkValues: [1, 1 + run.summary.benchmarkReturn],
    },
    drawdownCurve: { dates: [], values: [] },
    monthlyReturns: [],
    trades: [],
    endPositions: [],
  },
};

function missingReport() {
  return HttpResponse.json({ message: '报告不存在或无权访问' }, { status: 404 });
}

export function createReportHandlers() {
  let sampleDeleted = false;
  return [
    http.post('*/api/report/list', async ({ request }) => {
      const {
        type,
        keyword,
        statuses,
        page = 1,
        pageSize = 20,
      } = (await request.json()) as ListReportsParams;
      const captured: ReportListItem[] = reportData.list.data.items;
      const reports = captured.length ? captured : sampleDeleted ? [] : [sample];
      const matches = reports.filter(
        (item) =>
          (!type || item.type === type) &&
          (!statuses?.length || statuses.includes(item.status)) &&
          (!keyword?.trim() || item.title.toLowerCase().includes(keyword.trim().toLowerCase()))
      );
      return HttpResponse.json({
        code: 0,
        message: '',
        data: {
          items: matches.slice((page - 1) * pageSize, page * pageSize),
          total: matches.length,
          page,
          pageSize,
        },
      });
    }),
    http.post('*/api/report/detail', async ({ request }) => {
      const body = (await request.json()) as { reportId?: unknown } | null;
      if (sampleDeleted || body?.reportId !== sample.id) return missingReport();
      return HttpResponse.json({ code: 0, message: '', data: sampleDetail });
    }),
    http.post('*/api/report/delete', async ({ request }) => {
      const body = (await request.json()) as { reportId?: unknown } | null;
      if (sampleDeleted || body?.reportId !== sample.id) return missingReport();
      sampleDeleted = true;
      return HttpResponse.json({ code: 0, message: '', data: { deleted: true } });
    }),
  ];
}
