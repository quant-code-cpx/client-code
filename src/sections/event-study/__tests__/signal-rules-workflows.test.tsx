/** @vitest-environment jsdom */

import type { SignalRule, EventTypeItem, ScanJobResult } from 'src/api/event-study';

import { vi } from 'vitest';
import { act, screen, within, waitFor, fireEvent } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';
import { createAuthenticatedContext } from 'src/test/factories/auth-context';
import {
  getScanJob,
  listSignalRules,
  scanSignalsAsync,
  deleteSignalRule,
  updateSignalRule,
} from 'src/api/event-study';

import { SignalRulesTab } from '../signal-rules-tab';

vi.mock('src/api/event-study', () => ({
  getScanJob: vi.fn(),
  listSignalRules: vi.fn(),
  scanSignalsAsync: vi.fn(),
  deleteSignalRule: vi.fn(),
  updateSignalRule: vi.fn(),
}));

vi.mock('../signal-rule-wizard-dialog', () => ({
  SignalRuleWizardDialog: ({
    open,
    onClose,
    onSaved,
    editingRule,
  }: {
    open: boolean;
    onClose: () => void;
    onSaved: () => void;
    editingRule: SignalRule | null;
  }) =>
    open ? (
      <section role="dialog" aria-label="规则向导">
        <span>{editingRule ? `编辑向导：${editingRule.name}` : '创建向导'}</span>
        <button type="button" onClick={onSaved}>
          模拟保存
        </button>
        <button type="button" onClick={onClose}>
          关闭向导
        </button>
      </section>
    ) : null,
}));

const receipt = { jobId: 'job-1', status: 'QUEUED', tradeDate: '20260812' } as const;
const completed: ScanJobResult = {
  ...receipt,
  status: 'COMPLETED',
  state: 'completed',
  progress: 100,
  result: { tradeDate: '20260812', signalsGenerated: 12, completedAt: '2026-08-12T08:01:00Z' },
  failedReason: null,
  createdAt: '2026-08-12T08:00:00Z',
  processedAt: '2026-08-12T08:00:01Z',
  finishedAt: '2026-08-12T08:01:00Z',
};

const eventTypes: EventTypeItem[] = [
  { type: 'FORECAST', label: '业绩预告', description: '业绩预告' },
];

const activeRule: SignalRule = {
  id: 7,
  userId: 1,
  name: '增长规则',
  description: '利润增长超过阈值',
  eventType: 'FORECAST',
  conditions: { pChangeMin: { gte: 20 } },
  signalType: 'BUY',
  status: 'ACTIVE',
  createdAt: '2026-08-01T00:00:00Z',
  updatedAt: '2026-08-12T00:00:00Z',
};

const pausedRule: SignalRule = {
  ...activeRule,
  id: 8,
  name: '自定义事件规则',
  description: null,
  eventType: 'CUSTOM_EVENT',
  signalType: 'SELL',
  status: 'PAUSED',
};

function listResult(items: SignalRule[] = [activeRule, pausedRule]) {
  return { items, total: 45, page: 1, pageSize: 20 };
}

function renderRules(role: 'USER' | 'SUPER_ADMIN' = 'USER') {
  return renderWithProviders(<SignalRulesTab eventTypes={eventTypes} />, {
    authContext: createAuthenticatedContext({ role }),
  });
}

describe('SignalRulesTab workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(scanSignalsAsync).mockResolvedValue(receipt);
    vi.mocked(listSignalRules).mockResolvedValue(listResult());
    vi.mocked(updateSignalRule).mockResolvedValue(activeRule);
    vi.mocked(deleteSignalRule).mockResolvedValue(activeRule);
  });

  it('分页 Body 从 1 开始，展示后端/未知枚举，并正确打开创建与编辑向导', async () => {
    const { user } = renderRules();

    expect(await screen.findByText('增长规则')).toBeInTheDocument();
    expect(listSignalRules).toHaveBeenNthCalledWith(
      1,
      { page: 1, pageSize: 20 },
      expect.any(AbortSignal)
    );
    expect(screen.getByText('利润增长超过阈值')).toBeInTheDocument();
    expect(screen.getByText('业绩预告')).toBeInTheDocument();
    expect(screen.getByText('CUSTOM_EVENT')).toBeInTheDocument();
    expect(screen.getByText('买入')).toBeInTheDocument();
    expect(screen.getByText('卖出')).toBeInTheDocument();
    expect(screen.getByText('活跃')).toBeInTheDocument();
    expect(screen.getByText('已暂停')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '创建信号规则' }));
    expect(screen.getByRole('dialog', { name: '规则向导' })).toHaveTextContent('创建向导');
    await user.click(screen.getByRole('button', { name: '模拟保存' }));
    await waitFor(() => expect(listSignalRules).toHaveBeenCalledTimes(2));
    await user.click(screen.getByRole('button', { name: '关闭向导' }));

    await user.click(screen.getAllByRole('button', { name: '编辑' })[0]);
    expect(screen.getByRole('dialog', { name: '规则向导' })).toHaveTextContent(
      '编辑向导：增长规则'
    );
    await user.click(screen.getByRole('button', { name: '关闭向导' }));

    await user.click(screen.getByRole('button', { name: /next page/i }));
    await waitFor(() =>
      expect(listSignalRules).toHaveBeenLastCalledWith(
        { page: 2, pageSize: 20 },
        expect.any(AbortSignal)
      )
    );
    await user.click(screen.getByRole('combobox', { name: '每页行数' }));
    await user.click(screen.getByRole('option', { name: '50' }));
    await waitFor(() =>
      expect(listSignalRules).toHaveBeenLastCalledWith(
        { page: 1, pageSize: 50 },
        expect.any(AbortSignal)
      )
    );
  });

  it('启停状态按当前行反转并刷新列表；API 错误保留可诊断信息', async () => {
    const { user } = renderRules();
    expect(await screen.findByText('增长规则')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '暂停' }));
    await waitFor(() => expect(updateSignalRule).toHaveBeenCalledWith(7, { status: 'PAUSED' }));
    await waitFor(() => expect(listSignalRules).toHaveBeenCalledTimes(2));

    vi.mocked(updateSignalRule).mockRejectedValueOnce(new Error('规则状态冲突'));
    await user.click(screen.getByRole('button', { name: '启用' }));
    expect(await screen.findByText('规则状态冲突')).toBeInTheDocument();
    expect(updateSignalRule).toHaveBeenLastCalledWith(8, { status: 'ACTIVE' });
  });

  it('删除必须二次确认；成功刷新，失败时不静默关闭对话框', async () => {
    const { user } = renderRules();
    expect(await screen.findByText('增长规则')).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: '删除' })[0]);
    let dialog = screen.getByRole('dialog', { name: '确认删除' });
    expect(
      within(dialog).getByText('确定删除信号规则「增长规则」吗？此操作不可撤销。')
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: '取消' }));
    expect(deleteSignalRule).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: '确认删除' })).not.toBeInTheDocument()
    );

    await user.click(screen.getAllByRole('button', { name: '删除' })[0]);
    dialog = screen.getByRole('dialog', { name: '确认删除' });
    await user.click(within(dialog).getByRole('button', { name: '删除' }));
    await waitFor(() => expect(deleteSignalRule).toHaveBeenCalledWith(7));
    await waitFor(() => expect(listSignalRules).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: '确认删除' })).not.toBeInTheDocument()
    );

    vi.mocked(deleteSignalRule).mockRejectedValueOnce(new Error('规则仍有运行任务'));
    await user.click(screen.getAllByRole('button', { name: '删除' })[1]);
    dialog = screen.getByRole('dialog', { name: '确认删除' });
    await user.click(within(dialog).getByRole('button', { name: '删除' }));
    expect(await within(dialog).findByText('规则仍有运行任务')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: '删除' })).toBeEnabled();
    expect(screen.getByRole('dialog', { name: '确认删除' })).toBeInTheDocument();
  });

  it('覆盖加载、空、Error 与非 Error 列表失败，普通用户不暴露管理扫描', async () => {
    let resolveList: (value: ReturnType<typeof listResult>) => void = () => undefined;
    vi.mocked(listSignalRules).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveList = resolve;
        })
    );
    const first = renderRules();
    expect(document.querySelectorAll('.MuiSkeleton-root').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: '手动扫描' })).not.toBeInTheDocument();
    resolveList(listResult([]));
    expect(await screen.findByText('暂无信号规则')).toBeInTheDocument();
    first.unmount();

    vi.mocked(listSignalRules).mockRejectedValueOnce(new Error('规则服务不可用'));
    const second = renderRules();
    expect(await screen.findByText('规则服务不可用')).toBeInTheDocument();
    second.unmount();

    vi.mocked(listSignalRules).mockRejectedValueOnce('offline');
    renderRules();
    expect(await screen.findByText('加载规则失败')).toBeInTheDocument();
  });

  it('删除提交中阻止二次确认和关闭，失败后允许原地重试', async () => {
    let reject!: (error: Error) => void;
    vi.mocked(deleteSignalRule).mockReturnValueOnce(
      new Promise((_, fail) => {
        reject = fail;
      })
    );
    const { user } = renderRules();
    await screen.findByText('增长规则');
    await user.click(screen.getAllByRole('button', { name: '删除' })[0]);
    const dialog = screen.getByRole('dialog', { name: '确认删除' });
    const confirm = within(dialog).getByRole('button', { name: '删除' });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await user.keyboard('{Escape}');
    expect(deleteSignalRule).toHaveBeenCalledTimes(1);
    expect(within(dialog).getByRole('button', { name: '取消' })).toBeDisabled();
    expect(confirm).toBeDisabled();
    expect(dialog).toBeVisible();
    await act(async () => reject(new Error('正在运行')));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('正在运行');
    await user.click(confirm);
    expect(deleteSignalRule).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(listSignalRules).toHaveBeenCalledTimes(2));
  });

  it('末页删除后回到有效页，删空时保留首页空态', async () => {
    vi.mocked(listSignalRules)
      .mockResolvedValueOnce({ ...listResult([activeRule]), total: 21 })
      .mockResolvedValueOnce({ ...listResult([pausedRule]), total: 21, page: 2 })
      .mockResolvedValueOnce({ ...listResult([]), total: 20, page: 2 })
      .mockResolvedValueOnce({ ...listResult([activeRule]), total: 20 })
      .mockResolvedValueOnce({ ...listResult([]), total: 0 });
    const { user } = renderRules();
    await user.click(await screen.findByRole('button', { name: /next page/i }));
    expect(await screen.findByText('自定义事件规则')).toBeInTheDocument();
    const remove = async () => {
      await user.click(screen.getByRole('button', { name: '删除' }));
      const dialog = screen.getByRole('dialog', { name: '确认删除' });
      await user.click(within(dialog).getByRole('button', { name: '删除' }));
      await waitFor(() => expect(dialog).not.toBeInTheDocument());
    };
    await remove();
    expect(await screen.findByText('增长规则')).toBeInTheDocument();
    expect(vi.mocked(listSignalRules).mock.calls.map(([q]) => q.page)).toEqual([1, 2, 2, 1]);
    await remove();
    expect(await screen.findByText('暂无信号规则')).toBeInTheDocument();
    expect(listSignalRules).toHaveBeenCalledTimes(5);
  });

  it('暂停后翻页，写入完成只刷新当前页并忽略过期读取', async () => {
    let finish!: (rule: SignalRule) => void;
    let rejectOld!: (error: Error) => void;
    vi.mocked(updateSignalRule).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    vi.mocked(listSignalRules)
      .mockResolvedValueOnce(listResult([activeRule]))
      .mockReturnValueOnce(
        new Promise((_, reject) => {
          rejectOld = reject;
        })
      )
      .mockResolvedValueOnce({ ...listResult([pausedRule]), page: 2 });
    const { user } = renderRules();
    await user.click(await screen.findByRole('button', { name: '暂停' }));
    await user.click(screen.getByRole('button', { name: /next page/i }));
    await act(async () => finish(pausedRule));
    expect(vi.mocked(listSignalRules).mock.calls.map(([q]) => q.page)).toEqual([1, 2, 2]);
    expect(vi.mocked(listSignalRules).mock.calls[1][1]?.aborted).toBe(true);
    await act(async () => rejectOld(new Error('过期错误')));
    expect(screen.getByText('自定义事件规则')).toBeInTheDocument();
    expect(screen.queryByText('过期错误')).not.toBeInTheDocument();
  });

  it('应用后端扫描进度和嵌套结果，重试查询沿用原任务，保留失败原因', async () => {
    vi.mocked(getScanJob)
      .mockRejectedValueOnce(new Error('轮询网络中断'))
      .mockResolvedValueOnce(completed)
      .mockResolvedValueOnce({
        ...completed,
        status: 'FAILED',
        state: 'failed',
        progress: 10,
        result: null,
        failedReason: '行情源缺口',
      });
    const { user } = renderRules('SUPER_ADMIN');
    await screen.findByText('增长规则');
    const scan = screen.getByRole('button', { name: '手动扫描' });
    await user.click(scan);
    expect(await screen.findByText(/轮询网络中断/)).toBeInTheDocument();
    expect(scan).toBeDisabled();
    await user.click(screen.getByRole('button', { name: '重试查询' }));
    expect(await screen.findByText('共生成信号 12 条')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: '扫描完成' })).toHaveAttribute(
      'aria-valuenow',
      '100'
    );
    expect(scanSignalsAsync).toHaveBeenCalledTimes(1);
    expect(vi.mocked(getScanJob).mock.calls.map(([jobId]) => jobId)).toEqual(['job-1', 'job-1']);
    await waitFor(() => expect(listSignalRules).toHaveBeenCalledTimes(2));
    await user.click(scan);
    expect(await screen.findByText('扫描失败')).toBeInTheDocument();
    expect(screen.getByText('行情源缺口')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    vi.mocked(scanSignalsAsync).mockRejectedValueOnce(new Error('扫描队列已满'));
    await user.click(scan);
    expect(await screen.findByText('扫描队列已满')).toBeInTheDocument();
  });

  it('切换分页大小后继续追踪扫描，关闭提示不影响查询', async () => {
    vi.mocked(getScanJob)
      .mockResolvedValueOnce({
        ...completed,
        status: 'RUNNING',
        state: 'active',
        progress: 10,
        result: null,
      })
      .mockResolvedValueOnce(completed);
    const { user } = renderRules('SUPER_ADMIN');
    await screen.findByText('增长规则');
    await user.click(screen.getByRole('button', { name: '手动扫描' }));
    expect(await screen.findByRole('progressbar', { name: '信号扫描中' })).toHaveAttribute(
      'aria-valuenow',
      '10'
    );
    await user.click(screen.getByRole('button', { name: '关闭' }));
    await user.click(screen.getByRole('combobox', { name: '每页行数' }));
    await user.click(screen.getByRole('option', { name: '50' }));
    expect(await screen.findByText('共生成信号 12 条', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(listSignalRules).toHaveBeenLastCalledWith(
      { page: 1, pageSize: 50 },
      expect.any(AbortSignal)
    );
  });
});
