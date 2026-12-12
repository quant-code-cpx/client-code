import { useState } from 'react';
import { screen } from '@testing-library/react';

import { render, userEvent, renderWithProviders } from 'src/test/test-utils';

import { DEFAULT_FORM, COST_PRESETS } from '../constants';
import { BacktestCostConfig } from '../backtest-cost-config';
import { BacktestExecutionConfig } from '../backtest-execution-config';

function Editor() {
  const [form, setForm] = useState(DEFAULT_FORM);
  const [valid, setValid] = useState(true);
  return (
    <>
      <BacktestCostConfig
        form={form}
        onChange={(patch) => setForm((previous) => ({ ...previous, ...patch }))}
        onCostValidChange={setValid}
      />
      <output>{valid ? form.minCommission : '不可提交'}</output>
    </>
  );
}

describe('回测成本编辑', () => {
  it('清空后逐键输入经过预设值时保持自定义模式和焦点', async () => {
    const { user } = renderWithProviders(<Editor />);
    await user.click(screen.getByText('自定义'));
    const input = screen.getByLabelText('最低手续费（元）');
    await user.clear(input);
    expect(input).toHaveValue(null);
    expect(screen.getByText('不可提交')).toBeInTheDocument();
    await user.keyboard('5');
    expect(input).toHaveFocus();
    await user.keyboard('.5');
    expect(input).toHaveFocus();
    expect(input).toHaveValue(5.5);
    expect(screen.getByText('5.5')).toBeInTheDocument();
    await user.click(screen.getByText('券商优惠（万 1.5）'));
    expect(input).not.toBeInTheDocument();
    await user.click(screen.getByText('自定义'));
    expect(screen.getByLabelText('手续费率')).toHaveValue(0.00015);
    await user.click(screen.getByText('还原默认'));
    expect(screen.getByText('默认（万 3）')).toHaveAttribute('aria-pressed', 'true');
  });

  it('切换草稿时按新配置识别交易成本', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <BacktestExecutionConfig costRevision={1} form={DEFAULT_FORM} onChange={vi.fn()} />
    );
    await user.click(screen.getByText('自定义'));
    await user.clear(screen.getByLabelText('手续费率'));
    rerender(
      <BacktestExecutionConfig
        costRevision={2}
        form={{ ...DEFAULT_FORM, ...COST_PRESETS[2] }}
        onChange={vi.fn()}
      />
    );
    expect(screen.getByText('机构（万 0.5）')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByLabelText('手续费率')).not.toBeInTheDocument();
  });
});
