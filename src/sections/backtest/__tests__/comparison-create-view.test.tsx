/** @vitest-environment jsdom */

import type { ReactNode } from 'react';
import type { ComparisonConfigResponse } from 'src/api/backtest';

import { vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';
import { getRunDetail, createComparison } from 'src/api/backtest';

import { ComparisonCreateView } from '../view/comparison-create-view';

import type { ComparisonStrategyFormItem } from '../types';

const routerPush = vi.hoisted(() => vi.fn());

vi.mock('src/api/backtest', () => ({
  getRunDetail: vi.fn(),
  createComparison: vi.fn(),
}));
vi.mock('src/routes/hooks', () => ({ useRouter: () => ({ push: routerPush }) }));
vi.mock('src/routes/components', () => ({
  RouterLink: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock('src/layouts/dashboard', () => ({
  DashboardContent: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock('src/components/iconify', () => ({ Iconify: () => null }));
vi.mock('src/components/date-picker', () => ({
  DatePicker: ({
    label,
    value,
  }: {
    label: string;
    value: { format: (fmt: string) => string } | null;
  }) => (
    <span>
      {label}：{value?.format('YYYY-MM-DD') ?? '-'}
    </span>
  ),
}));
vi.mock('../comparison-strategy-card', () => ({
  ComparisonStrategyCard: ({
    index,
    item,
    onChange,
    onRemove,
    canRemove,
  }: {
    index: number;
    item: ComparisonStrategyFormItem;
    onChange: (next: ComparisonStrategyFormItem) => void;
    onRemove: () => void;
    canRemove: boolean;
  }) => (
    <section aria-label={`策略卡 ${index + 1}`}>
      <span>{item.label}</span>
      <span>{item.strategyType}</span>
      <button
        type="button"
        onClick={() =>
          onChange({
            label: '增强策略',
            strategyType: 'MA_CROSS_SINGLE',
            strategyConfig: {
              tsCode: '000001.SZ',
              shortWindow: 5,
              longWindow: 20,
              allowFlat: false,
            },
            rebalanceFrequency: 'WEEKLY',
          })
        }
      >
        修改策略 {index + 1}
      </button>
      <button type="button" onClick={onRemove} disabled={!canRemove}>
        移除策略 {index + 1}
      </button>
    </section>
  ),
}));

const comparisonConfig: ComparisonConfigResponse = {
  groupId: 'source-group',
  commonConfig: {
    name: '旧对比',
    startDate: '20260102',
    endDate: '20260630',
    benchmarkTsCode: '000001.SH',
    universe: 'CSI500',
    initialCapital: 2_000_000,
  },
  strategies: [
    {
      label: null,
      type: 'MA_CROSS_SINGLE',
      config: { tsCode: '600519.SH' },
      freq: 'WEEKLY',
    },
    {
      label: '价值策略',
      strategyType: 'FACTOR_RANKING',
      strategyConfig: { factorName: 'pb', topN: 20 },
      rebalanceFrequency: 'MONTHLY',
    },
  ],
};

describe('ComparisonCreateView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    window.history.replaceState({}, '');
    vi.mocked(createComparison).mockResolvedValue({
      groupId: 'group-1',
      jobId: 'job-1',
      status: 'QUEUED',
    });
  });

  it('编辑策略并以 YYYYMMDD Body 创建任务，保存 jobId 后导航详情', async () => {
    const { user } = renderWithProviders(<ComparisonCreateView />);

    expect(screen.getAllByRole('region', { name: /策略卡/ })).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: '添加策略 (2/10)' }));
    expect(screen.getAllByRole('region', { name: /策略卡/ })).toHaveLength(3);
    await user.click(screen.getByRole('button', { name: '移除策略 3' }));
    expect(screen.getAllByRole('region', { name: /策略卡/ })).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: '修改策略 1' }));
    const name = screen.getByRole('textbox', { name: '对比名称（可选）' });
    await user.type(name, '多模型基准对比');
    const capital = screen.getByRole('spinbutton', { name: '初始资金' });
    await user.clear(capital);
    await user.type(capital, '1500000');
    await user.click(screen.getByRole('button', { name: '提交对比任务' }));

    await waitFor(() =>
      expect(createComparison).toHaveBeenCalledWith(
        expect.objectContaining({
          name: '多模型基准对比',
          startDate: '20200101',
          endDate: '20241231',
          benchmarkTsCode: '000300.SH',
          universe: 'HS300',
          initialCapital: 1_500_000,
          strategies: expect.arrayContaining([
            {
              label: '增强策略',
              strategyType: 'MA_CROSS_SINGLE',
              strategyConfig: {
                tsCode: '000001.SZ',
                shortWindow: 5,
                longWindow: 20,
                allowFlat: false,
              },
              rebalanceFrequency: 'WEEKLY',
            },
          ]),
        })
      )
    );
    expect(window.sessionStorage.getItem('compare:job:group-1')).toBe('job-1');
    expect(routerPush).toHaveBeenCalledWith('/backtest/comparison/group-1', {
      state: { jobId: 'job-1' },
    });
  });

  it('复制配置兼容新旧字段与紧凑日期，提交仍保持后端日期契约', async () => {
    const { user } = renderWithProviders(<ComparisonCreateView />, {
      initialEntries: [{ pathname: '/backtest/comparison/create', state: { comparisonConfig } }],
    });

    expect(screen.getByRole('textbox', { name: '对比名称（可选）' })).toHaveValue('旧对比（复制）');
    expect(screen.getByText('开始日期：2026-01-02')).toBeInTheDocument();
    expect(screen.getByText('结束日期：2026-06-30')).toBeInTheDocument();
    expect(screen.getByText('策略1')).toBeInTheDocument();
    expect(screen.getByText('价值策略')).toBeInTheDocument();
    expect(getRunDetail).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: '提交对比任务' }));
    expect(createComparison).toHaveBeenCalledWith(
      expect.objectContaining({
        name: '旧对比（复制）',
        startDate: '20260102',
        endDate: '20260630',
        benchmarkTsCode: '000001.SH',
        universe: 'CSI500',
        initialCapital: 2_000_000,
        strategies: [
          {
            label: '策略1',
            strategyType: 'MA_CROSS_SINGLE',
            strategyConfig: {
              tsCode: '600519.SH',
              shortWindow: 5,
              longWindow: 20,
              allowFlat: false,
            },
            rebalanceFrequency: 'WEEKLY',
          },
          {
            label: '价值策略',
            strategyType: 'FACTOR_RANKING',
            strategyConfig: { factorName: 'pb', rankOrder: 'desc', topN: 20 },
            rebalanceFrequency: 'MONTHLY',
          },
        ],
      })
    );
  });

  it.each([2, 10])('按来源顺序完整预填 %i 条历史回测', async (length) => {
    const sourceRunIds = Array.from({ length }, (_, index) => `run-${index + 1}`);
    const details = sourceRunIds.map((runId, index) => ({
      runId,
      name: `历史任务${index + 1}`,
      strategyType: index % 2 ? 'FACTOR_RANKING' : 'SCREENING_ROTATION',
      strategyConfig: { topN: index + 5 },
      rebalanceFrequency: 'MONTHLY',
      startDate: '20250101',
      endDate: '20251231',
      benchmarkTsCode: '000300.SH',
      universe: 'ALL_A',
      initialCapital: 800_000,
    }));
    vi.mocked(getRunDetail).mockImplementation(async (runId) => {
      const detail = details.find((item) => item.runId === runId);
      return detail as unknown as Awaited<ReturnType<typeof getRunDetail>>;
    });
    renderWithProviders(<ComparisonCreateView />, {
      initialEntries: [{ pathname: '/backtest/comparison/create', state: { sourceRunIds } }],
    });

    expect(screen.getByRole('button', { name: '正在预填…' })).toBeDisabled();
    expect(await screen.findByDisplayValue(`历史任务对比（${length} 条）`)).toBeInTheDocument();
    expect(vi.mocked(getRunDetail).mock.calls.map(([runId]) => runId)).toEqual(sourceRunIds);
    expect(screen.getAllByRole('region', { name: /策略卡/ })).toHaveLength(length);
  });

  it.each([
    { sourceRunIds: [] },
    { sourceRunIds: ['single'] },
    { sourceRunIds: Array.from({ length: 11 }, (_, index) => `run-${index}`) },
    { sourceRunIds: ['same', 'same'] },
    { sourceRunIds: ['valid', ''] },
  ])('非法历史选择 $sourceRunIds 不得截断或回落到默认策略', ({ sourceRunIds }) => {
    window.sessionStorage.setItem('compare:create-prefill:v1', JSON.stringify(comparisonConfig));
    renderWithProviders(<ComparisonCreateView />, {
      initialEntries: [{ pathname: '/backtest/comparison/create', state: { sourceRunIds } }],
    });
    expect(screen.getByRole('alert')).toHaveTextContent('请选择 2 至 10 条回测任务');
    expect(screen.getByRole('link', { name: '返回回测历史' })).toHaveAttribute(
      'href',
      '/backtest/runs'
    );
    expect(screen.queryByRole('region', { name: /策略卡/ })).toBeNull();
    expect(screen.queryByRole('button', { name: '提交对比任务' })).toBeNull();
    expect(getRunDetail).not.toHaveBeenCalled();
  });

  it('历史任务加载错误可重试，错误和不匹配的回执均不能提交默认策略', async () => {
    const sourceRunIds = ['bad-1', 'bad-2'];
    vi.mocked(getRunDetail)
      .mockRejectedValueOnce(new Error('历史任务已清理'))
      .mockResolvedValue(null as never);
    const { user } = renderWithProviders(<ComparisonCreateView />, {
      initialEntries: [{ pathname: '/backtest/comparison/create', state: { sourceRunIds } }],
    });
    expect(await screen.findByText('历史任务已清理')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '提交对比任务' })).toBeNull();
    await user.click(screen.getByRole('button', { name: '重试' }));
    expect(await screen.findByText('部分回测任务不可用，请返回回测历史重新选择')).toBeVisible();
    expect(getRunDetail).toHaveBeenCalledTimes(4);
  });

  it('创建失败保留可关闭错误，不写入 job 导航状态', async () => {
    vi.mocked(createComparison).mockRejectedValueOnce('offline');
    const { user } = renderWithProviders(<ComparisonCreateView />);
    await user.click(screen.getByRole('button', { name: '提交对比任务' }));
    expect(await screen.findByText('提交失败')).toBeInTheDocument();
    expect(routerPush).not.toHaveBeenCalled();
    expect(window.sessionStorage.length).toBe(0);
  });
});
