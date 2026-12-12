import type * as ReportApiModule from 'src/api/report';
import type * as ReactRouterDomModule from 'react-router-dom';

import { act, screen, within, waitFor, fireEvent } from '@testing-library/react';

import { ReportFormatError } from 'src/api/report';
import { renderWithProviders } from 'src/test/test-utils';

import { ReportListView } from '../report-list-view';
import { ReportDetailView } from '../report-detail-view';

const mocks = vi.hoisted(() => ({
  listReports: vi.fn(),
  getReportDetail: vi.fn(),
}));

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof ReactRouterDomModule>();
  return { ...actual, useParams: () => ({ id: 'report-pending' }) };
});

vi.mock('src/api/report', async (importOriginal) => {
  const actual = await importOriginal<typeof ReportApiModule>();
  return {
    ...actual,
    listReports: mocks.listReports,
    getReportDetail: mocks.getReportDetail,
  };
});

const pendingListItem: ReportApiModule.ReportListItem = {
  id: 'report-pending',
  type: 'STOCK',
  title: '生成中的报告',
  format: 'JSON',
  status: 'PENDING',
  fileSize: null,
  createdAt: '2026-08-09T00:00:00.000Z',
  completedAt: null,
};

const pendingReport: ReportApiModule.Report = {
  ...pendingListItem,
  userId: 7,
  params: {},
  data: null,
  filePath: null,
  errorMessage: null,
  progress: { stage: 'loading', percent: 10 },
};

function disabledTooltipWarnings(consoleError: ReturnType<typeof vi.spyOn>) {
  return consoleError.mock.calls
    .flat()
    .filter((value) => String(value).includes('disabled `button` child'));
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('量化报告 disabled Tooltip', () => {
  it('从第 2 页搜索时回到第 1 页，显示服务端筛选总数并保留同名记录', async () => {
    mocks.listReports
      .mockResolvedValueOnce({ items: [pendingListItem], total: 21 })
      .mockResolvedValueOnce({ items: [{ ...pendingListItem, title: '第二页' }], total: 21 })
      .mockResolvedValueOnce({
        items: [
          { ...pendingListItem, id: 'match-a', title: '关键词报告' },
          { ...pendingListItem, id: 'match-b', title: '关键词报告' },
        ],
        total: 2,
      });
    const { user } = renderWithProviders(<ReportListView />);
    await screen.findByText('共 21 份报告');
    await user.click(screen.getByRole('button', { name: '下一页' }));
    expect(await screen.findByText('第二页')).toBeInTheDocument();
    expect(mocks.listReports).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
    const input = screen.getByRole('textbox', { name: '搜索报告' });
    fireEvent.change(input, { target: { value: '  关键词  ' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(await screen.findAllByText('关键词报告')).toHaveLength(2);
    expect(screen.queryByText('按系列折叠')).not.toBeInTheDocument();
    expect(screen.getByText('共 2 份报告')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '下一页' })).toBeDisabled();
    expect(mocks.listReports).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1, pageSize: 20, keyword: '关键词' })
    );
    expect(mocks.listReports).toHaveBeenCalledTimes(3);
  });

  it('状态多选与关键词共同提交，过时的空结果或错误不能覆盖新查询', async () => {
    let rejectPrevious!: (error: Error) => void;
    mocks.listReports
      .mockResolvedValueOnce({ items: [pendingListItem], total: 21 })
      .mockReturnValueOnce(
        new Promise((_, reject) => {
          rejectPrevious = reject;
        })
      )
      .mockResolvedValueOnce({
        items: [{ ...pendingListItem, id: 'match-2', title: '已命中的报告', status: 'FAILED' }],
        total: 1,
      })
      .mockResolvedValueOnce({ items: [], total: 0 })
      .mockResolvedValueOnce({ items: [pendingListItem], total: 21 });
    const { user } = renderWithProviders(<ReportListView />);
    await screen.findByText('共 21 份报告');
    fireEvent.change(screen.getByRole('textbox', { name: '搜索报告' }), {
      target: { value: 'match' },
    });
    await waitFor(() => expect(mocks.listReports).toHaveBeenCalledTimes(2));
    await user.click(screen.getByRole('button', { name: '失败' }));
    expect(await screen.findByText('已命中的报告')).toBeInTheDocument();
    expect(mocks.listReports).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1, keyword: 'match', statuses: ['FAILED'] })
    );
    await act(async () => rejectPrevious(new Error('迟到的错误')));
    expect(screen.queryByText('迟到的错误')).not.toBeInTheDocument();
    expect(screen.getByText('已命中的报告')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '已完成' }));
    expect(await screen.findByText('没有匹配的报告，请调整筛选条件')).toBeInTheDocument();
    expect(mocks.listReports).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1, keyword: 'match', statuses: ['FAILED', 'COMPLETED'] })
    );
    await user.click(screen.getByRole('button', { name: '清空筛选' }));
    expect(await screen.findByText('共 21 份报告')).toBeInTheDocument();
    expect(mocks.listReports).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1, keyword: undefined, statuses: undefined })
    );
  });

  it.each([
    [
      '没有删除确认',
      '{"code":0,"data":null}',
      'application/json',
      '服务端未确认删除，请刷新列表核实',
    ],
    ['HTML', '<html>proxy</html>', 'text/html', '服务器响应格式异常，请稍后重试'],
    ['无数据的错误信封', '{"code":9001,"message":"无权限"}', 'application/json', '无权限'],
  ])('删除遇到 %s 保留确认框且不显示已删除', async (_, body, type, message) => {
    mocks.listReports.mockResolvedValueOnce({
      items: [{ ...pendingListItem, status: 'COMPLETED' }],
      total: 1,
    });
    const { user } = renderWithProviders(<ReportListView />);
    await user.click(await screen.findByRole('button', { name: '删除' }));
    const dialog = await screen.findByRole('dialog');
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(body, { headers: { 'content-type': type } }));
    try {
      await user.click(within(dialog).getByRole('button', { name: '删除' }));
      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(dialog).toBeVisible();
      expect(screen.queryByText('已删除')).not.toBeInTheDocument();
      expect(mocks.listReports).toHaveBeenCalledTimes(1);
    } finally {
      fetch.mockRestore();
    }
  });

  it('报告内容残缺显示格式错误，重试可恢复', async () => {
    mocks.getReportDetail
      .mockRejectedValueOnce(new ReportFormatError())
      .mockResolvedValueOnce(pendingReport);
    const { user } = renderWithProviders(<ReportDetailView />);
    expect(await screen.findByText(/报告数据格式异常/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: '报告详情' })).toBeVisible();
    expect(screen.getByRole('button', { name: '返回列表' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: '重试' }));
    expect(await screen.findByRole('heading', { name: '生成中的报告' })).toBeInTheDocument();
    expect(screen.queryByText(/报告数据格式异常/)).not.toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('无批注的报告不展示未开放的操作或空栏', async () => {
    mocks.getReportDetail.mockResolvedValueOnce({ ...pendingReport, status: 'COMPLETED' });
    renderWithProviders(<ReportDetailView />);
    await screen.findByRole('heading', { name: '生成中的报告' });
    expect(screen.queryByText('我的批注')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /分享|笔记/ })).not.toBeInTheDocument();
  });

  it('列表加载时由 span 承载刷新 Tooltip', async () => {
    mocks.listReports.mockReturnValueOnce(new Promise(() => undefined));
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    renderWithProviders(<ReportListView />);

    const refreshButton = screen.getByRole('button', { name: '刷新' });
    await waitFor(() => expect(refreshButton).toBeDisabled());
    expect(refreshButton.parentElement?.tagName).toBe('SPAN');
    expect(disabledTooltipWarnings(consoleError)).toHaveLength(0);

    consoleError.mockRestore();
  });

  it('生成中报告的禁用操作由 span 承载 Tooltip', async () => {
    mocks.getReportDetail.mockResolvedValueOnce(pendingReport);
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    renderWithProviders(<ReportDetailView />);

    expect(await screen.findByRole('heading', { name: '生成中的报告' })).toBeInTheDocument();
    const printButton = screen.getByRole('button', { name: '打印' });
    const regenerateButton = screen.getByRole('button', { name: '重新生成（未开放）' });
    expect(printButton).toBeDisabled();
    expect(regenerateButton).toBeDisabled();
    expect(printButton.parentElement?.tagName).toBe('SPAN');
    expect(regenerateButton.parentElement?.tagName).toBe('SPAN');
    expect(disabledTooltipWarnings(consoleError)).toHaveLength(0);

    consoleError.mockRestore();
  });

  it('列表中的生成中报告也保留可触发 Tooltip 的包装层', async () => {
    mocks.listReports.mockResolvedValueOnce({ items: [pendingListItem], total: 1 });

    renderWithProviders(<ReportListView />);

    const regenerateButton = await screen.findByRole('button', { name: '重新生成（未开放）' });
    expect(regenerateButton).toBeDisabled();
    expect(regenerateButton.parentElement?.tagName).toBe('SPAN');
  });
});
