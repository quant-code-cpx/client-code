import { useState } from 'react';
import { screen } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';

import { WF_OPTIMIZE_METRIC_OPTIONS } from '../constants';
import { WalkForwardParamSpaceEditor } from '../walk-forward-param-space-editor';

import type { ParamSearchSpaceItemLocal } from '../types';

function Editor() {
  const [value, setValue] = useState<Record<string, ParamSearchSpaceItemLocal>>({
    topN: { type: 'range', min: 5, max: 10, step: 5 },
  });
  return (
    <>
      <WalkForwardParamSpaceEditor
        value={value}
        onChange={setValue}
        availableParams={[
          { key: 'topN', label: '持仓数量', defaultMin: 5, defaultMax: 10, defaultStep: 5 },
        ]}
      />
      <output aria-label="搜索参数">{JSON.stringify(value)}</output>
    </>
  );
}

it('只提供两类滚动验证均支持的优化指标', () => {
  expect(WF_OPTIMIZE_METRIC_OPTIONS.map((item) => item.value).sort()).toEqual([
    'calmarRatio',
    'sharpeRatio',
    'sortinoRatio',
    'totalReturn',
  ]);
});

it('逐字输入枚举时保留分隔符，模式切换不残留互斥参数', async () => {
  const { user } = renderWithProviders(<Editor />);
  await user.click(screen.getByRole('combobox', { name: '搜索类型' }));
  await user.click(await screen.findByRole('option', { name: '枚举搜索' }));
  const field = screen.getByRole('textbox', { name: /枚举值/ });
  await user.type(field, '5,10，20');
  expect(field).toHaveValue('5,10，20');
  expect(screen.getByLabelText('搜索参数').textContent).toBe(
    JSON.stringify({ topN: { type: 'enum', values: [5, 10, 20] } })
  );
  await user.click(screen.getByRole('combobox', { name: '搜索类型' }));
  await user.click(await screen.findByRole('option', { name: '区间搜索' }));
  expect(screen.getByLabelText('搜索参数').textContent).toBe(
    JSON.stringify({ topN: { type: 'range', min: 5, max: 10, step: 5 } })
  );
});
