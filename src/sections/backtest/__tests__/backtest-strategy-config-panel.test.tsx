import { useState } from 'react';
import { screen, waitFor, fireEvent } from '@testing-library/react';

import { searchStocks } from 'src/api/stock';
import { renderWithProviders } from 'src/test/test-utils';

import { BacktestStrategyConfigPanel } from '../backtest-strategy-config-panel';

import type { BacktestRunForm } from '../types';

// ----------------------------------------------------------------------

vi.mock('src/api/stock', () => ({ searchStocks: vi.fn() }));

const form: BacktestRunForm = {
  name: '',
  startDate: '2020-01-01',
  endDate: '2024-12-31',
  initialCapital: 1_000_000,
  benchmarkTsCode: '000300.SH',
  universe: 'HS300',
  customUniverseTsCodes: [],
  rebalanceFrequency: 'MONTHLY',
  priceMode: 'NEXT_OPEN',
  enableTradeConstraints: false,
  enableT1Restriction: true,
  partialFillEnabled: true,
  commissionRate: 0.0003,
  stampDutyRate: 0.0005,
  minCommission: 5,
  slippageBps: 5,
  maxPositions: 20,
  maxWeightPerStock: 0.1,
  minDaysListed: 60,
  strategyConfig: { tsCode: '', shortWindow: 5, longWindow: 20, allowFlat: false },
};

function MaForm({ initialCode = '' }: { initialCode?: string }) {
  const [state, setState] = useState({
    ...form,
    strategyConfig: { ...form.strategyConfig, tsCode: initialCode },
  } as BacktestRunForm);
  return (
    <>
      <BacktestStrategyConfigPanel
        selectedTemplateId="MA_CROSS_SINGLE"
        form={state}
        onChange={(patch) => setState((current) => ({ ...current, ...patch }))}
      />
      <output data-testid="configured-code">{String(state.strategyConfig.tsCode)}</output>
    </>
  );
}

describe('BacktestStrategyConfigPanel 股票搜索', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('只选择回测支持的因子，亿元输入转为万元且不重复配置上市天数', async () => {
    const onChange = vi.fn();
    const { user } = renderWithProviders(
      <BacktestStrategyConfigPanel
        selectedTemplateId="FACTOR_RANKING"
        form={{
          ...form,
          strategyConfig: { factorName: 'pe_ttm', optionalFilters: { minTotalMv: 20000 } },
        }}
        onChange={onChange}
      />
    );
    const field = screen.getByRole('spinbutton', { name: '最小市值（亿元）' });
    expect(field).toHaveValue(2);
    fireEvent.change(field, { target: { value: '12.5' } });
    expect(onChange).toHaveBeenCalledWith({
      strategyConfig: expect.objectContaining({ optionalFilters: { minTotalMv: 125000 } }),
    });
    expect(screen.queryByLabelText('最小上市天数')).toBeNull();
    await user.click(screen.getByRole('combobox', { name: '因子名称' }));
    expect(await screen.findByRole('option', { name: 'roe' })).toBeInTheDocument();
    expect(screen.getAllByRole('option')).toHaveLength(12);
  });

  it('恢复股票代码无需搜索，改写文本后清除已配置代码并等待选择', async () => {
    vi.mocked(searchStocks).mockResolvedValue({
      items: [
        { tsCode: '600519.SH', name: '贵州茅台', symbol: null, industry: null, market: null },
      ],
      total: 1,
    });
    const { user } = renderWithProviders(<MaForm initialCode="000001.SZ" />);
    const input = screen.getByRole('combobox', { name: '股票代码' });
    expect(input).toHaveValue('000001.SZ');
    expect(searchStocks).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: '茅台' } });
    await user.tab();
    expect(screen.getByTestId('configured-code')).toBeEmptyDOMElement();
    await user.click(input);
    await user.click(await screen.findByRole('option', { name: /贵州茅台/ }));
    expect(screen.getByTestId('configured-code')).toHaveTextContent('600519.SH');
  });

  it('新建单股策略使用 searchStocks，并在选择后保留候选', async () => {
    vi.mocked(searchStocks).mockResolvedValue({
      items: [
        {
          tsCode: '000001.SZ',
          symbol: '000001',
          name: '平安银行',
          market: '主板',
          industry: '银行',
          listStatus: 'L',
        },
        {
          tsCode: '600519.SH',
          symbol: '600519',
          name: '贵州茅台',
          market: '主板',
          industry: '白酒',
          listStatus: 'L',
        },
      ],
      total: 2,
    });

    const { user } = renderWithProviders(<MaForm />);

    await user.type(screen.getByRole('combobox', { name: '股票代码' }), '000001');

    const option = await screen.findByRole('option', { name: '000001.SZ 平安银行' });
    await waitFor(() => {
      expect(searchStocks).toHaveBeenLastCalledWith({ keyword: '000001', limit: 20 });
    });

    const callCountBeforeSelection = vi.mocked(searchStocks).mock.calls.length;
    await user.click(option);

    expect(screen.getByRole('combobox', { name: '股票代码' })).toHaveValue('000001.SZ 平安银行');
    expect(searchStocks).toHaveBeenCalledTimes(callCountBeforeSelection);
    expect(searchStocks).not.toHaveBeenCalledWith({
      keyword: '000001.SZ 平安银行',
      limit: 20,
    });
  });

  it('透传服务端 cnspell 搜索结果，不按展示 label 二次过滤', async () => {
    vi.mocked(searchStocks).mockResolvedValue({
      items: [
        {
          tsCode: '000001.SZ',
          symbol: '000001',
          name: '平安银行',
          market: '主板',
          industry: '银行',
          listStatus: 'L',
        },
      ],
      total: 1,
    });

    const { user } = renderWithProviders(<MaForm />);

    const optionLabel = '000001.SZ 平安银行';
    expect(optionLabel).not.toMatch(/PAYH/i);

    await user.type(screen.getByRole('combobox', { name: '股票代码' }), 'PAYH');

    await waitFor(() => {
      expect(searchStocks).toHaveBeenLastCalledWith({ keyword: 'PAYH', limit: 20 });
    });
    expect(await screen.findByRole('option', { name: optionLabel })).toBeInTheDocument();
  });

  it('单股策略 allowFlat 开关有稳定的 id/name', () => {
    renderWithProviders(
      <BacktestStrategyConfigPanel
        selectedTemplateId="MA_CROSS_SINGLE"
        form={form}
        fieldIdPrefix="comparison-strategy-2"
        onChange={vi.fn()}
      />
    );

    expect(screen.getByRole('checkbox', { name: '允许空仓（死叉后清空持仓）' })).toHaveAttribute(
      'id',
      'comparison-strategy-2-allow-flat'
    );
    expect(screen.getByRole('checkbox', { name: '允许空仓（死叉后清空持仓）' })).toHaveAttribute(
      'name',
      'comparison-strategy-2-allowFlat'
    );
  });
});
