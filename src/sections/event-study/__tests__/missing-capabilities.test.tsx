import type * as EventStudyApi from 'src/api/event-study';

import { act, screen, waitFor } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';
import { createAuthenticatedContext } from 'src/test/factories/auth-context';

import { OverviewTab } from '../overview-tab';
import { SignalRulesTab } from '../signal-rules-tab';
import { EventAnalysisTab } from '../event-analysis-tab';

const apiMocks = vi.hoisted(() => ({
  listSignalRules: vi.fn(),
  getEventCalendar: vi.fn(),
  getSignalRuleStats: vi.fn(),
  backtestSignalRule: vi.fn(),
  analyzeEvent: vi.fn(),
  analyzeBySegment: vi.fn(),
}));

vi.mock('src/api/event-study', async (importOriginal) => {
  const actual = await importOriginal<typeof EventStudyApi>();
  return { ...actual, ...apiMocks };
});

vi.mock('../signal-rule-wizard-dialog', () => ({ SignalRuleWizardDialog: () => null }));
vi.mock('../_shared/progress-snackbar', () => ({ ProgressSnackbar: () => null }));
vi.mock('../event-calendar-heatmap', () => ({
  EventCalendarHeatmap: () => <div>事件日历热图</div>,
}));
vi.mock('src/components/date-picker', () => ({ DatePicker: () => <div /> }));
vi.mock('../event-analysis-chart', () => ({
  getAnalysisPreDays: () => 5,
  EventAnalysisChart: () => <div>整体分析图</div>,
}));
vi.mock('../event-analysis-summary-cards', () => ({
  EventAnalysisSummaryCards: () => <div>整体分析摘要</div>,
}));
vi.mock('../event-analysis-samples-table', () => ({
  EventAnalysisSamplesTable: ({ title }: { title: string }) => <div>{title}</div>,
}));

const activeRule: EventStudyApi.SignalRule = {
  id: 7,
  userId: 1,
  name: '业绩预告规则',
  description: null,
  eventType: 'FORECAST',
  conditions: {},
  signalType: 'BUY',
  status: 'ACTIVE',
  createdAt: '2026-08-01T00:00:00.000Z',
  updatedAt: '2026-08-01T00:00:00.000Z',
};

beforeEach(() => {
  vi.clearAllMocks();
  apiMocks.listSignalRules.mockResolvedValue({
    items: [activeRule],
    total: 1,
    page: 1,
    pageSize: 20,
  });
  apiMocks.getEventCalendar.mockResolvedValue({ cells: [] });
  apiMocks.analyzeEvent.mockResolvedValue({
    eventType: 'FORECAST',
    eventLabel: '业绩预告',
    sampleCount: 10,
    window: '-5,+20',
    benchmark: '000300.SH',
    aarSeries: [1],
    caarSeries: [1],
    caar: 0.02,
    tStatistic: 2,
    pValue: 0.04,
    topSamples: [],
    bottomSamples: [],
  });
});

describe('event-study unavailable capability degradation', () => {
  it('lists rules without requesting missing stats and disables rule backtest', async () => {
    renderWithProviders(<SignalRulesTab eventTypes={[]} />, {
      authContext: createAuthenticatedContext(),
    });

    expect(await screen.findByText('业绩预告规则')).toBeInTheDocument();
    expect(apiMocks.getSignalRuleStats).not.toHaveBeenCalled();
    expect(apiMocks.backtestSignalRule).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: '规则回测未开放' })).toBeDisabled();
    expect(
      screen.getByText('规则统计与规则回测能力尚未开放；创建、编辑、启停和信号扫描不受影响。')
    ).toBeInTheDocument();
  });

  it('keeps overview rule data while marking statistics unavailable', async () => {
    renderWithProviders(<OverviewTab />);

    expect(await screen.findByText('业绩预告规则')).toBeInTheDocument();
    expect(screen.getByText('规则统计能力尚未开放')).toBeInTheDocument();
    await waitFor(() => expect(apiMocks.getEventCalendar).toHaveBeenCalledTimes(1));
    expect(apiMocks.getSignalRuleStats).not.toHaveBeenCalled();
  });

  it('keeps overall analysis available while segment analysis stays disabled', async () => {
    const { user } = renderWithProviders(
      <EventAnalysisTab
        eventTypes={[{ type: 'FORECAST', label: '业绩预告', description: '业绩预告事件' }]}
      />
    );

    await user.click(screen.getByRole('combobox', { name: '事件类型 *' }));
    await user.click(screen.getByRole('option', { name: '业绩预告' }));
    await user.click(screen.getByRole('button', { name: '开始分析' }));

    expect(await screen.findByText('整体分析摘要')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '分段对比（未开放）' })).toBeDisabled();
    expect(
      screen.getByText('分段对比能力尚未开放；整体事件分析结果仍可正常使用。')
    ).toBeInTheDocument();
    expect(apiMocks.analyzeEvent).toHaveBeenCalledTimes(1);
    expect(apiMocks.analyzeBySegment).not.toHaveBeenCalled();
  });

  it('活跃规则失败可独立重试，保留成功日历，日历失败也可独立恢复', async () => {
    apiMocks.getEventCalendar.mockResolvedValueOnce({ cells: [{ date: '20260812', count: 1 }] });
    apiMocks.listSignalRules.mockRejectedValueOnce(new Error('读取规则失败'));
    const first = renderWithProviders(<OverviewTab />);
    expect(await screen.findByText('读取规则失败')).toBeInTheDocument();
    expect(screen.getByText('事件日历热图')).toBeInTheDocument();
    expect(screen.queryByText('暂无活跃规则')).not.toBeInTheDocument();
    await first.user.click(screen.getByRole('button', { name: '重试' }));
    expect(await screen.findByText('业绩预告规则')).toBeInTheDocument();
    expect(apiMocks.getEventCalendar).toHaveBeenCalledTimes(1);
    first.unmount();

    apiMocks.getEventCalendar.mockRejectedValueOnce(new Error('日历加载错误'));
    apiMocks.listSignalRules.mockResolvedValueOnce({ items: [], total: 0 });
    const second = renderWithProviders(<OverviewTab />);
    expect(await screen.findByText('日历加载错误')).toBeInTheDocument();
    expect(screen.getByText('暂无活跃规则')).toBeInTheDocument();
    await second.user.click(screen.getByRole('button', { name: '重试' }));
    expect(await screen.findByText('该时段暂无事件')).toBeInTheDocument();
    expect(apiMocks.listSignalRules).toHaveBeenCalledTimes(3);
  });

  it('活跃规则跨页读取，首屏已暂停的规则不造成假空态', async () => {
    apiMocks.listSignalRules
      .mockResolvedValueOnce({ items: [{ ...activeRule, status: 'PAUSED' }], total: 2 })
      .mockResolvedValueOnce({ items: [activeRule], total: 2 });
    renderWithProviders(<OverviewTab />);
    expect(await screen.findByText('业绩预告规则')).toBeInTheDocument();
    expect(apiMocks.listSignalRules).toHaveBeenLastCalledWith(
      { page: 2, pageSize: 50 },
      expect.any(AbortSignal)
    );
  });

  it('首次分析显示骨架，切换参数后失败不混入旧摘要，重试时区分无样本', async () => {
    const { user, container } = renderWithProviders(
      <EventAnalysisTab
        eventTypes={[
          { type: 'FORECAST', label: '业绩预告', description: '' },
          { type: 'REPURCHASE', label: '股票回购', description: '' },
        ]}
      />
    );
    expect(screen.getByText(/点击“开始分析”/)).toBeInTheDocument();
    const select = screen.getByRole('combobox', { name: '事件类型 *' });
    const analyze = screen.getByRole('button', { name: '开始分析' });
    await user.click(select);
    await user.click(screen.getByRole('option', { name: '业绩预告' }));
    await user.click(analyze);
    expect(await screen.findByText('整体分析摘要')).toBeInTheDocument();
    await user.click(select);
    await user.click(screen.getByRole('option', { name: '股票回购' }));
    expect(screen.queryByText('整体分析摘要')).not.toBeInTheDocument();
    let reject!: (reason: Error) => void;
    apiMocks.analyzeEvent.mockImplementationOnce(
      () =>
        new Promise((_, fail) => {
          reject = fail;
        })
    );
    await user.click(analyze);
    expect(container.querySelector('.MuiSkeleton-root')).toBeInTheDocument();
    await act(async () => reject(new Error('回购数据不可用')));
    expect(screen.getByText('回购数据不可用')).toBeInTheDocument();
    expect(screen.queryByText('整体分析摘要')).not.toBeInTheDocument();
    apiMocks.analyzeEvent.mockResolvedValueOnce({ sampleCount: 0 });
    await user.click(screen.getByRole('button', { name: '重试' }));
    expect(await screen.findByText(/本次分析没有有效样本/)).toBeInTheDocument();
    expect(apiMocks.analyzeEvent).toHaveBeenLastCalledWith(
      expect.objectContaining({ eventType: 'REPURCHASE' }),
      expect.any(AbortSignal)
    );
    expect(screen.queryByText('整体分析摘要')).not.toBeInTheDocument();
  });

  it('分析在途时修改条件，旧请求失效且不写入错误或结果', async () => {
    const { user, container } = renderWithProviders(
      <EventAnalysisTab eventTypes={[{ type: 'FORECAST', label: '业绩预告', description: '' }]} />
    );
    let resolve!: (data: { sampleCount: number }) => void;
    apiMocks.analyzeEvent.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        })
    );
    await user.click(screen.getByRole('combobox', { name: '事件类型 *' }));
    await user.click(screen.getByRole('option', { name: '业绩预告' }));
    await user.click(screen.getByRole('button', { name: '开始分析' }));
    expect(container.querySelector('.MuiSkeleton-root')).toBeInTheDocument();
    await user.click(screen.getByRole('combobox', { name: '基准' }));
    await user.click(screen.getAllByRole('option')[1]);
    expect(apiMocks.analyzeEvent.mock.calls[0][1].aborted).toBe(true);
    await act(async () => resolve({ sampleCount: 20 }));
    expect(screen.queryByText('整体分析摘要')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '开始分析' })).toBeEnabled();
  });
});
