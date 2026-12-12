/** @vitest-environment jsdom */

import type { ReactNode } from 'react';
import type { StrategyTemplate, ValidateBacktestRunResponse } from 'src/api/backtest';

import { screen, waitFor } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';
import { createRun, getStrategyTemplates } from 'src/api/backtest';

import { buildCopyState } from '../utils/copied-run';
import { BacktestWorkbenchView } from '../view/backtest-workbench-view';

const routerPush = vi.hoisted(() => vi.fn());
const resetValidation = vi.hoisted(() => vi.fn());
const validateNow = vi.hoisted(() => vi.fn());
const validationInput = vi.hoisted(() => vi.fn());
const autoValidateState = vi.hoisted(() => ({
  validation: null as ValidateBacktestRunResponse | null,
  validating: false,
  validationError: '',
  validationStale: false,
}));

vi.mock('src/api/backtest', () => ({
  createRun: vi.fn(),
  getStrategyTemplates: vi.fn(),
}));
vi.mock('src/auth', () => ({ useAuth: () => ({ userProfile: { id: 7 } }) }));
vi.mock('src/routes/hooks', () => ({ useRouter: () => ({ push: routerPush }) }));
vi.mock('src/layouts/dashboard', () => ({
  DashboardContent: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock('src/components/iconify', () => ({ Iconify: () => null }));
vi.mock('src/sections/backtest/hooks/use-auto-validate', () => ({
  useAutoValidate: (options: unknown) => {
    validationInput(options);
    return {
      ...autoValidateState,
      validateNow,
      resetValidation,
      setValidation: vi.fn(),
    };
  },
}));
vi.mock('src/sections/backtest/backtest-config-form', () => ({
  BacktestConfigForm: ({ onChange }: { onChange: (patch: Record<string, unknown>) => void }) => (
    <div>
      <button
        type="button"
        onClick={() => onChange({ universe: 'CUSTOM', customUniverseTsCodes: [] })}
      >
        清空股票池
      </button>
      <button
        type="button"
        onClick={() =>
          onChange({ universe: 'CUSTOM', customUniverseTsCodes: ['600519.SH', '000001.SZ'] })
        }
      >
        选择两只
      </button>
    </div>
  ),
}));
vi.mock('src/sections/backtest/backtest-strategy-config-panel', () => ({
  BacktestStrategyConfigPanel: () => <div>策略参数</div>,
}));
vi.mock('src/sections/backtest/backtest-template-cards', () => ({
  BacktestTemplateCards: ({
    templates,
    onSelect,
  }: {
    templates: StrategyTemplate[];
    onSelect: (id: string) => void;
  }) => (
    <div>
      {templates.map((item) => (
        <button key={item.id} type="button" onClick={() => onSelect(item.id)}>
          {item.name}
        </button>
      ))}
    </div>
  ),
}));
vi.mock('src/sections/backtest/backtest-validate-panel', () => ({
  BacktestValidatePanel: () => <div>校验结果</div>,
}));
vi.mock('src/sections/backtest/backtest-submit-summary', () => ({
  BacktestSubmitSummary: ({
    onValidate,
    onSubmit,
    submitting,
  }: {
    onValidate: () => void;
    onSubmit: () => void;
    submitting: boolean;
  }) => (
    <div>
      <button type="button" onClick={onValidate}>
        立即校验
      </button>
      <button type="button" onClick={onSubmit} disabled={submitting}>
        开始回测
      </button>
    </div>
  ),
}));
vi.mock('src/sections/backtest/backtest-draft-drawer', () => ({
  BacktestDraftDrawer: () => null,
}));
vi.mock('src/sections/backtest/backtest-running-runs-badge', () => ({
  BacktestRunningRunsBadge: ({ onOpenRun }: { onOpenRun: (id: string) => void }) => (
    <button type="button" onClick={() => onOpenRun('run-active')}>
      运行中任务
    </button>
  ),
}));
vi.mock('src/sections/backtest/utils/local-auto-saved-draft', () => ({
  readLocalAutoSavedDraft: vi.fn(() => null),
  writeLocalAutoSavedDraft: vi.fn(),
  toLocalAutoSavedDraft: vi.fn(),
}));

describe('BacktestWorkbenchView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState({}, '');
    autoValidateState.validationError = '';
    autoValidateState.validation = validValidation();
    autoValidateState.validating = false;
    autoValidateState.validationStale = false;
    validateNow.mockResolvedValue(validValidation());
  });

  it('模板加载失败可局部重试，空结果给出明确降级状态', async () => {
    vi.mocked(getStrategyTemplates)
      .mockRejectedValueOnce(new Error('模板接口不可用'))
      .mockResolvedValueOnce({ templates: [] });

    const { user } = renderWithProviders(<BacktestWorkbenchView />);

    expect(await screen.findByRole('alert')).toHaveTextContent('模板接口不可用');
    await user.click(screen.getByRole('button', { name: '重试' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('模板服务暂不可用，请稍后再试。');
    expect(getStrategyTemplates).toHaveBeenCalledTimes(2);
  });

  it('提交已校验配置，展示成功反馈并可进入任务进度', async () => {
    vi.mocked(getStrategyTemplates).mockResolvedValue({ templates: [template()] });
    vi.mocked(createRun).mockResolvedValue({ runId: 'run-1', jobId: 'job-1', status: 'QUEUED' });

    const { user } = renderWithProviders(<BacktestWorkbenchView />);

    expect(await screen.findByRole('button', { name: '轮动策略' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '开始回测' }));

    await waitFor(() => expect(createRun).toHaveBeenCalledTimes(1));
    expect(validationInput.mock.lastCall?.[0].query).not.toHaveProperty('customUniverseTsCodes');
    expect(vi.mocked(createRun).mock.calls[0][0]).not.toHaveProperty('customUniverseTsCodes');
    expect(createRun).toHaveBeenCalledWith(
      expect.objectContaining({
        strategyType: 'SCREENING_ROTATION',
        strategyConfig: expect.objectContaining({ rankBy: 'totalMv', topN: 20 }),
        startDate: expect.stringMatching(/^\d{8}$/),
        endDate: expect.stringMatching(/^\d{8}$/),
        benchmarkTsCode: '000300.SH',
        initialCapital: 1_000_000,
      })
    );
    expect(await screen.findByText('回测任务已提交，你可以继续调整参数。')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '查看进度' }));
    expect(routerPush).toHaveBeenCalledWith('/backtest/runs/run-1');
  });

  it('自定义股票池不能为空，提交时保留 CUSTOM 和股票列表，手动入口隐藏无条件模板', async () => {
    vi.mocked(getStrategyTemplates).mockResolvedValue({
      templates: [template(), { ...template(), id: 'FACTOR_SCREENING_ROTATION', name: '因子筛选' }],
    });
    vi.mocked(createRun).mockResolvedValue({ runId: 'custom-id', jobId: 'job', status: 'QUEUED' });
    const { user } = renderWithProviders(<BacktestWorkbenchView />);
    await screen.findByRole('button', { name: '轮动策略' });
    expect(screen.queryByText('因子筛选')).not.toBeInTheDocument();
    await user.click(screen.getByText('清空股票池'));
    await user.click(screen.getByText('开始回测'));
    expect(createRun).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('至少选择一只股票');
    expect(validationInput.mock.lastCall?.[0].enabled).toBe(false);
    await user.click(screen.getByText('选择两只'));
    const { query, enabled } = validationInput.mock.calls[validationInput.mock.calls.length - 1][0];
    expect(enabled).toBe(true);
    expect(query).toMatchObject({
      universe: 'CUSTOM',
      customUniverseTsCodes: ['600519.SH', '000001.SZ'],
    });
    await user.click(screen.getByText('开始回测'));
    expect(vi.mocked(createRun).mock.calls[0][0]).toMatchObject(query);
    expect(createRun).toHaveBeenCalledWith(
      expect.objectContaining({
        universe: 'CUSTOM',
        customUniverseTsCodes: ['600519.SH', '000001.SZ'],
      })
    );
  });

  it('跨会话从详情恢复零费用、非默认约束及自定义股票池，上市天数单一取值', async () => {
    vi.mocked(getStrategyTemplates).mockResolvedValue({ templates: [template()] });
    vi.mocked(createRun).mockResolvedValue({ runId: 'copy-test', jobId: 'job', status: 'QUEUED' });
    const settings = {
      commissionRate: 0,
      stampDutyRate: 0.0007,
      minCommission: 0,
      slippageBps: 21,
      maxPositions: 9,
      maxWeightPerStock: 0.24,
      minDaysListed: 18,
      enableTradeConstraints: false,
      enableT1Restriction: false,
      partialFillEnabled: false,
      universe: 'CUSTOM',
      customUniverseTsCodes: ['600519.SH'],
    };
    const usr = buildCopyState({
      ...settings,
      runId: 'source',
      strategyType: 'SCREENING_ROTATION',
      name: '原任务',
      startDate: '2025-01-01',
      endDate: '2025-12-31',
      benchmarkTsCode: '000300.SH',
      initialCapital: 350000,
      rebalanceFrequency: 'WEEKLY',
      priceMode: 'NEXT_CLOSE',
      strategyConfig: { minDaysListed: 99 },
    });
    window.history.replaceState({ usr }, '');
    const { user } = renderWithProviders(<BacktestWorkbenchView />);
    await user.click(await screen.findByText('开始回测'));
    expect(createRun).toHaveBeenCalledOnce();
    expect(createRun).toHaveBeenLastCalledWith(
      expect.objectContaining({
        ...settings,
        strategyConfig: expect.objectContaining({ minDaysListed: 18 }),
      })
    );
  });

  it('历史回测缺少参数时需先核对默认值', async () => {
    vi.mocked(getStrategyTemplates).mockResolvedValue({ templates: [template()] });
    vi.mocked(createRun).mockResolvedValue({ runId: 'new-copy', jobId: 'job', status: 'QUEUED' });
    window.history.replaceState(
      { usr: { missingFields: ['佣金费率'], strategyType: 'SCREENING_ROTATION' } },
      ''
    );
    const { user } = renderWithProviders(<BacktestWorkbenchView />);
    await screen.findByText(/原任务未提供佣金费率/);
    await user.click(screen.getByText('开始回测'));
    expect(createRun).not.toHaveBeenCalled();
    await user.click(screen.getByText('已核对配置'));
    await user.click(screen.getByText('开始回测'));
    expect(createRun).toHaveBeenCalledOnce();
  });

  it('均线择时缺少已选股票时，即使仍有旧校验也不能提交', async () => {
    vi.mocked(getStrategyTemplates).mockResolvedValue({
      templates: [{ ...template(), id: 'MA_CROSS_SINGLE', name: '均线择时' }],
    });
    const { user } = renderWithProviders(<BacktestWorkbenchView />);
    await user.click(await screen.findByRole('button', { name: '均线择时' }));
    await screen.findByText('请先选择均线择时策略的股票');
    expect(validationInput.mock.lastCall?.[0].enabled).toBe(false);
    await user.click(screen.getByText('立即校验'));
    await user.click(screen.getByText('开始回测'));
    expect(validateNow).not.toHaveBeenCalled();
    expect(createRun).not.toHaveBeenCalled();
  });

  it('校验失败时展示服务端原因', async () => {
    vi.mocked(getStrategyTemplates).mockResolvedValue({ templates: [template()] });
    autoValidateState.validationError = '不支持所选因子';
    renderWithProviders(<BacktestWorkbenchView />);
    expect(await screen.findByText('不支持所选因子')).toBeInTheDocument();
  });

  it('立即校验与运行中入口保持可用', async () => {
    vi.mocked(getStrategyTemplates).mockResolvedValue({ templates: [template()] });
    const { user } = renderWithProviders(<BacktestWorkbenchView />);
    await screen.findByRole('button', { name: '轮动策略' });
    await user.click(screen.getByRole('button', { name: '立即校验' }));
    expect(validateNow).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: '运行中任务' }));
    expect(routerPush).toHaveBeenCalledWith('/backtest/runs/run-active');
  });
});

function template(): StrategyTemplate {
  return {
    id: 'SCREENING_ROTATION',
    name: '轮动策略',
    description: '测试模板',
    category: 'SCREENING',
    parameterSchema: [],
  };
}

function validValidation(): ValidateBacktestRunResponse {
  return {
    isValid: true,
    warnings: [],
    errors: [],
    dataReadiness: {
      hasDaily: true,
      hasAdjFactor: true,
      hasTradeCal: true,
      hasIndexDaily: true,
      hasStkLimit: true,
      hasSuspendD: true,
      hasIndexWeight: true,
    },
    stats: {
      tradingDays: 720,
      estimatedUniverseSize: 300,
      earliestAvailableDate: '20200101',
      latestAvailableDate: '20260813',
    },
  };
}
