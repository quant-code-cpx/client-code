import type { AgentResponse } from 'src/api/agent';

import { act, screen, waitFor } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';

import { AgentReportPreviewDialog } from '../components/agent-report-preview-dialog';
import { AgentReportLibraryDialog } from '../components/agent-report-library-dialog';

const mocks = vi.hoisted(() => ({ saveReport: vi.fn(), listReports: vi.fn(), getReport: vi.fn() }));

vi.mock('src/api/agent', () => ({ agentApi: mocks }));

type ReportSaveResponse = AgentResponse<'/agent/reports/save'>;

const preview: ReportSaveResponse = {
  requiresConfirmation: true,
  confirmationToken: 'confirmation-token-v1',
  preview: {
    runId: 'run_1',
    messageId: 'message_1',
    messageVersion: 1,
    title: '**贵州茅台估值研究**',
    summary: '关注估值与需求变化。',
    dataAsOf: '2026-07-22',
    citations: [
      {
        citationId: 'citation_1',
        blockId: 'block_1',
        claimKey: 'valuation',
        title: '上市公司公告',
        canonicalUrl: 'https://example.com/announcement',
        retrievedAt: '2026-07-22T10:00:00.000Z',
      },
    ],
    contentBlocks: [],
    confirmationExpiresAt: '2026-07-22T11:00:00.000Z',
  },
};

const saved: ReportSaveResponse = {
  requiresConfirmation: false,
  report: {
    reportId: 'report_1',
    runId: 'run_1',
    conversationId: 'conversation_1',
    messageId: 'message_1',
    messageVersion: 1,
    version: 1,
    status: 'QUEUED',
    title: '贵州茅台估值研究',
    summary: '关注估值与需求变化。',
    dataAsOf: '2026-07-22',
    journalId: null,
    errorMessage: null,
    createdAt: '2026-07-22T10:01:00.000Z',
    renderedAt: null,
    deletedAt: null,
  },
};

describe('AgentReportPreviewDialog', () => {
  beforeEach(() => {
    mocks.saveReport.mockReset();
  });

  it('RPT-UI-001: 打开仅请求预览，用户确认后才携带 token 与幂等键保存', async () => {
    mocks.saveReport.mockResolvedValueOnce(preview).mockResolvedValueOnce(saved);
    const onSaved = vi.fn();
    const { user } = renderWithProviders(
      <AgentReportPreviewDialog open runId="run_1" onClose={vi.fn()} onSaved={onSaved} />
    );

    expect(screen.getByRole('dialog')).not.toHaveAttribute('data-color-scheme');
    expect(await screen.findByText('贵州茅台估值研究')).toBeInTheDocument();
    expect(screen.queryByText('**贵州茅台估值研究**')).not.toBeInTheDocument();
    expect(screen.getByText('上市公司公告')).toBeInTheDocument();
    expect(mocks.saveReport).toHaveBeenCalledTimes(1);
    expect(mocks.saveReport).toHaveBeenCalledWith({ runId: 'run_1' }, expect.any(AbortSignal));
    expect(onSaved).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: '确认保存' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved.report));
    expect(mocks.saveReport).toHaveBeenCalledTimes(2);
    expect(mocks.saveReport).toHaveBeenLastCalledWith(
      expect.objectContaining({
        confirmationToken: 'confirmation-token-v1',
        clientRequestId: expect.any(String),
      })
    );
  });

  it('RPT-UI-002: 投资日志变更后必须刷新预览，不能用旧 token 确认写入', async () => {
    const refreshed = {
      ...preview,
      confirmationToken: 'confirmation-token-v2',
      preview: { ...preview.preview!, confirmationExpiresAt: '2026-07-22T11:05:00.000Z' },
    } satisfies ReportSaveResponse;
    mocks.saveReport
      .mockResolvedValueOnce(preview)
      .mockResolvedValueOnce(refreshed)
      .mockResolvedValueOnce(saved);
    const onSaved = vi.fn();
    const { user } = renderWithProviders(
      <AgentReportPreviewDialog open runId="run_1" onClose={vi.fn()} onSaved={onSaved} />
    );

    await screen.findByText('贵州茅台估值研究');
    await user.type(screen.getByLabelText('投资判断'), '估值回落后分批观察');

    expect(screen.getByRole('button', { name: '确认保存' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: '更新预览' }));

    await waitFor(() =>
      expect(mocks.saveReport).toHaveBeenLastCalledWith(
        {
          runId: 'run_1',
          journal: { thesis: '估值回落后分批观察' },
        },
        expect.any(AbortSignal)
      )
    );
    expect(screen.getByRole('button', { name: '确认保存' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: '确认保存' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved.report));
    expect(mocks.saveReport).toHaveBeenLastCalledWith(
      expect.objectContaining({
        confirmationToken: 'confirmation-token-v2',
        clientRequestId: expect.any(String),
        journal: { thesis: '估值回落后分批观察' },
      })
    );
  });

  it('RPT-UI-003: 报告标题可编辑，刷新预览后的标题与确认请求保持一致', async () => {
    const title = '中文在线跟踪纪要—2026-08-23';
    const refreshed = {
      ...preview,
      confirmationToken: 'confirmation-token-title',
      preview: { ...preview.preview!, title },
    } satisfies ReportSaveResponse;
    const savedWithTitle = {
      ...saved,
      report: { ...saved.report!, title },
    } satisfies ReportSaveResponse;
    mocks.saveReport
      .mockResolvedValueOnce(preview)
      .mockResolvedValueOnce(refreshed)
      .mockResolvedValueOnce(savedWithTitle);
    const onSaved = vi.fn();
    const { user } = renderWithProviders(
      <AgentReportPreviewDialog open runId="run_1" onClose={vi.fn()} onSaved={onSaved} />
    );

    const titleInput = await screen.findByRole('textbox', { name: '报告标题' });
    await user.clear(titleInput);
    await user.type(titleInput, title);

    expect(screen.getByRole('button', { name: '确认保存' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: '更新预览' }));

    await waitFor(() =>
      expect(mocks.saveReport).toHaveBeenLastCalledWith(
        { runId: 'run_1', title },
        expect.any(AbortSignal)
      )
    );
    expect(screen.getByRole('button', { name: '确认保存' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: '确认保存' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(savedWithTitle.report));
    expect(mocks.saveReport).toHaveBeenLastCalledWith(
      expect.objectContaining({
        confirmationToken: 'confirmation-token-title',
        clientRequestId: expect.any(String),
        title,
      })
    );
  });

  it('切换运行后忽略迟到的预览，确认时使用新报告的凭据', async () => {
    let resolveFirst!: (value: ReportSaveResponse) => void;
    mocks.saveReport
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveFirst = resolve;
        })
      )
      .mockResolvedValueOnce({
        ...preview,
        confirmationToken: 'token-2',
        preview: { ...preview.preview, title: '第二份报告', runId: 'run_2' },
      })
      .mockResolvedValueOnce({ ...saved, report: { ...saved.report, runId: 'run_2' } });
    const dialog = (runId: string) => (
      <AgentReportPreviewDialog open runId={runId} onClose={vi.fn()} onSaved={vi.fn()} />
    );
    const { rerender, user } = renderWithProviders(dialog('run_1'));
    rerender(dialog('run_2'));
    await screen.findByText('第二份报告');
    expect(mocks.saveReport.mock.calls[0][1].aborted).toBe(true);
    await act(async () => resolveFirst(preview));
    expect(screen.getByText('第二份报告')).toBeVisible();
    await user.click(screen.getByRole('button', { name: '确认保存' }));
    expect(mocks.saveReport).toHaveBeenLastCalledWith(
      expect.objectContaining({ confirmationToken: 'token-2' })
    );
  });

  it('报告库切换选择后，只允许删除当前展示的报告', async () => {
    const first = {
      ...saved.report,
      title: '报告甲',
      contentText: '甲正文',
      citations: [],
      contentBlocks: [],
    };
    const second = { ...first, reportId: 'report_2', title: '报告乙', contentText: '乙正文' };
    let resolveFirst!: (value: typeof first) => void;
    mocks.listReports.mockResolvedValueOnce({ items: [first, second], nextCursor: null });
    mocks.getReport
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveFirst = resolve;
        })
      )
      .mockResolvedValueOnce(second);
    const { user } = renderWithProviders(<AgentReportLibraryDialog open onClose={vi.fn()} />);
    await user.click(await screen.findByText('报告甲'));
    await user.click(screen.getByText('报告乙'));
    await screen.findByText('乙正文');
    await act(async () => resolveFirst(first));
    expect(screen.getByText('乙正文')).toBeVisible();
    expect(screen.getByRole('button', { name: '删除 报告乙' })).toBeVisible();
    expect(screen.queryByText('甲正文')).not.toBeInTheDocument();
  });
});
