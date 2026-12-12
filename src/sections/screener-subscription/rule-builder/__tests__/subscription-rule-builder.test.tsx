/** @vitest-environment jsdom */

import type { ScreenerSubscription } from 'src/api/screener-subscription';

import { Route, Routes } from 'react-router';
import { screen, waitFor } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';
import EditSubscription from 'src/pages/screener-subscription-edit';
import NewSubscription from 'src/pages/screener-subscription-builder';
import {
  createSubscription,
  updateSubscription,
  getSubscriptionById,
  getSubscriptionMetrics,
  previewSubscriptionRule,
  validateSubscriptionRule,
} from 'src/api/screener-subscription';

import { saveSubscriptionDraft } from '../draft-handoff';
import { SubscriptionRuleBuilder } from '../subscription-rule-builder';
import { DEFAULT_UNIVERSE, createBuilderState } from '../subscription-rule-reducer';

vi.mock('src/api/screener-subscription', () => ({
  createSubscription: vi.fn(),
  updateSubscription: vi.fn(),
  getSubscriptionById: vi.fn(),
  getSubscriptionMetrics: vi.fn(),
  previewSubscriptionRule: vi.fn(),
  validateSubscriptionRule: vi.fn(),
}));
vi.mock('src/components/iconify', () => ({ Iconify: () => null }));
vi.mock('src/layouts/dashboard', () => ({
  DashboardContent: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));

function renderSubscriptionPage(path: string) {
  return renderWithProviders(
    <Routes>
      <Route path="/stock/subscription/new" element={<NewSubscription />} />
      <Route path="/stock/subscription/:id/edit" element={<EditSubscription />} />
      <Route path="/stock/subscription/:id" element={<div>订阅已保存</div>} />
    </Routes>,
    { initialEntries: [path] }
  );
}

describe('SubscriptionRuleBuilder', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSubscriptionMetrics).mockResolvedValue({
      catalogVersion: 'catalog-v1',
      metrics: [
        {
          id: 'roe',
          filterKey: 'minRoe',
          version: 1,
          source: 'STOCK',
          category: '盈利',
          label: 'ROE',
          description: '净资产收益率',
          valueType: 'PERCENT',
          unit: '%',
          operators: ['GTE'],
          min: 0,
          max: 100,
          precision: 2,
          requiredDataSets: ['fina_indicator'],
          availability: 'ENABLED',
          semanticsVersion: 'v1',
        },
      ],
    });
    vi.mocked(validateSubscriptionRule).mockResolvedValue({ hasDuplicate: false });
    vi.mocked(previewSubscriptionRule).mockResolvedValue({
      ruleFingerprint: 'rule-v1',
      catalogVersion: 'catalog-v1',
      asOfTradeDate: '20260813',
      universeCount: 5000,
      matchedCount: 1,
      truncated: false,
      matchedStocks: [{ tsCode: '600519.SH', name: '贵州茅台' }],
      evidence: [],
      warnings: [],
      dataVersions: {},
      executionMs: 12,
    });
    vi.mocked(createSubscription).mockResolvedValue({ id: 9 } as ScreenerSubscription);
  });

  it('旧固定范围保留且阻止保存，不隐藏不再支持的条件', async () => {
    const { user } = renderWithProviders(
      <SubscriptionRuleBuilder
        initialState={createBuilderState({
          name: '旧规则',
          universe: { type: 'FIXED', tsCodes: ['600519.SH'] },
          ruleType: 'SIGNAL_EVENT',
          signalConditions: [{ metricId: 'macd', eventType: 'GOLDEN_CROSS' }],
        })}
        onBack={vi.fn()}
        onSaved={vi.fn()}
      />
    );
    expect(await screen.findByText(/指标目录中找不到 macd/)).toBeInTheDocument();
    expect(screen.getByDisplayValue('600519.SH')).toHaveAttribute('readonly');
    expect(screen.getByText('运行预览')).toBeDisabled();
    expect(screen.getByText('创建订阅')).toBeDisabled();
    await user.click(screen.getByLabelText('删除条件'));
    expect(screen.queryByText(/指标目录中找不到 macd/)).toBeNull();
    expect(screen.getByDisplayValue('600519.SH')).toBeInTheDocument();
    expect(createSubscription).not.toHaveBeenCalled();
  });

  it('指标目录失败时提示重试，成功后恢复原条件', async () => {
    vi.mocked(getSubscriptionMetrics).mockRejectedValueOnce(new Error('network'));
    const { user } = renderWithProviders(
      <SubscriptionRuleBuilder
        initialState={createBuilderState({ name: '高 ROE', filters: { minRoe: 12 } })}
        onBack={vi.fn()}
        onSaved={vi.fn()}
      />
    );
    expect(await screen.findByText(/指标目录加载失败/)).toBeInTheDocument();
    expect(screen.queryByText(/联调|mock|Metric Catalog/)).toBeNull();
    await user.click(screen.getByText('重试'));
    expect(await screen.findByDisplayValue('12')).toBeInTheDocument();
  });

  it('使用同一规则完成预览后创建活跃订阅', async () => {
    const onSaved = vi.fn();
    const { user } = renderWithProviders(
      <SubscriptionRuleBuilder
        initialState={createBuilderState({ name: '高 ROE', filters: { minRoe: 12 } })}
        onBack={vi.fn()}
        onSaved={onSaved}
      />
    );

    expect(await screen.findByDisplayValue('12')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '运行预览' }));

    expect(await screen.findByText('2026-08-13')).toBeInTheDocument();
    expect(validateSubscriptionRule).toHaveBeenCalledWith({
      ruleSpec: expect.objectContaining({ filters: { minRoe: 12 } }),
    });
    expect(previewSubscriptionRule).toHaveBeenCalledWith(
      expect.objectContaining({
        ruleSpec: expect.objectContaining({ filters: { minRoe: 12 } }),
        limit: 20,
      })
    );

    await user.click(screen.getByRole('button', { name: '创建订阅' }));

    await waitFor(() => expect(createSubscription).toHaveBeenCalledTimes(1));
    expect(createSubscription).toHaveBeenCalledWith(
      expect.objectContaining({
        name: '高 ROE',
        status: 'ACTIVE',
        ruleSpec: expect.objectContaining({ filters: { minRoe: 12 } }),
      })
    );
    expect(onSaved).toHaveBeenCalledWith(9);
  });

  it('新建页先校验名称，未预览的活跃规则不能保存，失败后保留草稿可重试', async () => {
    saveSubscriptionDraft({
      source: 'stock',
      ruleSpec: {
        type: 'STOCK_SCREENING',
        version: 1,
        universe: DEFAULT_UNIVERSE,
        filters: { minRoe: 12 },
      },
    });
    vi.mocked(createSubscription).mockRejectedValueOnce(new Error('当前订阅配额已满'));
    const { user } = renderSubscriptionPage('/stock/subscription/new');
    await screen.findByDisplayValue('12');
    const create = screen.getByRole('button', { name: '创建订阅' });
    await user.click(create);
    expect(screen.getByText(/请输入订阅名称/)).toBeInTheDocument();
    expect(validateSubscriptionRule).not.toHaveBeenCalled();
    await user.type(screen.getByRole('textbox', { name: /订阅名称/ }), '优选');
    await user.click(create);
    expect(await screen.findByText(/请先对当前规则成功运行预览/)).toBeInTheDocument();
    expect(createSubscription).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: '运行预览' }));
    await screen.findByText('2026-08-13');
    await user.click(create);
    expect(await screen.findByText('当前订阅配额已满')).toBeInTheDocument();
    expect(screen.getByDisplayValue('优选')).toBeInTheDocument();
    expect(screen.getByDisplayValue('12')).toBeInTheDocument();
    await user.click(create);
    expect(await screen.findByText('订阅已保存')).toBeInTheDocument();
    expect(createSubscription).toHaveBeenCalledTimes(2);
  });

  it('编辑页按原订阅版本保存，冲突后保留名称、频率和条件', async () => {
    const updatedAt = '2026-08-10T02:00:00Z';
    vi.mocked(getSubscriptionById).mockResolvedValue({
      id: 23,
      name: '原名称',
      strategyId: null,
      frequency: 'WEEKLY',
      status: 'PAUSED',
      filters: { minRoe: 12 },
      sortBy: null,
      sortOrder: null,
      lastRunAt: null,
      lastRunResult: null,
      lastMatchCodes: [],
      consecutiveFails: 0,
      createdAt: updatedAt,
      updatedAt,
    });
    vi.mocked(updateSubscription).mockRejectedValueOnce(new Error('订阅版本已变化'));
    const { user } = renderSubscriptionPage('/stock/subscription/23/edit');
    const name = await screen.findByDisplayValue('原名称');
    await screen.findByDisplayValue('12');
    await user.clear(name);
    await user.type(name, '新名称');
    await user.click(screen.getByRole('button', { name: '保存规则' }));
    expect(await screen.findByText('订阅版本已变化')).toBeInTheDocument();
    expect(getSubscriptionById).toHaveBeenCalledWith(23);
    expect(updateSubscription).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 23,
        name: '新名称',
        frequency: 'WEEKLY',
        status: 'PAUSED',
        expectedUpdatedAt: updatedAt,
        ruleSpec: expect.objectContaining({ filters: { minRoe: 12 } }),
      })
    );
    expect(screen.getByDisplayValue('新名称')).toBeInTheDocument();
    expect(screen.getByDisplayValue('12')).toBeInTheDocument();
  });
});
