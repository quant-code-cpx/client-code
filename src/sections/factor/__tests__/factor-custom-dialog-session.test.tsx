import type { FactorDetail } from 'src/api/factor';

import { act, screen, fireEvent } from '@testing-library/react';

import { apiClient } from 'src/api/client';
import { deferred } from 'src/test/deferred';
import { render } from 'src/test/test-utils';

import { FactorCustomDialog } from '../factor-custom-dialog';

const post = vi.spyOn(apiClient, 'post');

function factor(name: string): FactorDetail {
  return {
    id: 'id-' + name,
    name,
    label: '名称' + name,
    description: '说明' + name,
    category: 'CUSTOM',
    sourceType: 'CUSTOM_SQL',
    isBuiltin: false,
    expression: 'close + 2',
  };
}

const a = factor('factor_a');
const b = factor('factor_b');
const onClose = vi.fn();
const onSuccess = vi.fn();
function dialog(target?: FactorDetail, open = true) {
  return (
    <FactorCustomDialog
      open={open}
      tradeDate="20260810"
      onClose={onClose}
      onSuccess={onSuccess}
      editFactor={target && { id: target.id, name: target.name }}
    />
  );
}
const expression = () => screen.getByRole('textbox', { name: /表达式/ });
const change = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } });

beforeEach(() => {
  vi.clearAllMocks();
  post.mockReset();
});

it('新建草稿不进入编辑会话，编辑从详情回填，刷新保留本次输入，关闭重开清空', async () => {
  const view = render(dialog(undefined, false));
  view.rerender(dialog());
  change(screen.getByRole('textbox', { name: /因子标识/ }), a.name);
  change(screen.getByRole('textbox', { name: /中文名称/ }), a.label);
  change(expression(), 'close + 5');
  expect(screen.getByRole('combobox', { name: '分类' })).toBeInTheDocument();
  fireEvent.click(screen.getByText('取消'));
  view.rerender(dialog(undefined, false));
  post.mockResolvedValueOnce(b);
  view.rerender(dialog(b));
  expect(await screen.findByDisplayValue(b.name)).toBeDisabled();
  expect(post).toHaveBeenCalledWith(
    '/api/factor/detail',
    { factorName: b.name },
    expect.any(AbortSignal)
  );
  expect(expression()).toHaveValue('close + 2');
  change(expression(), 'open + 1');
  change(screen.getByLabelText('描述'), '');
  view.rerender(dialog({ ...b }));
  expect(post).toHaveBeenCalledTimes(1);
  expect(expression()).toHaveValue('open + 1');
  const update = deferred<unknown>();
  post.mockReturnValueOnce(update.promise);
  fireEvent.click(screen.getByText('保存'));
  expect(post).toHaveBeenLastCalledWith('/api/factor/custom/update', {
    name: b.name,
    label: b.label,
    description: '',
    category: 'CUSTOM',
    expression: 'open + 1',
  });
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
  expect(onClose).toHaveBeenCalledTimes(1);
  view.rerender(dialog(b, false));
  post.mockResolvedValueOnce(b);
  view.rerender(dialog(b));
  expect(await screen.findByDisplayValue('close + 2')).toBeInTheDocument();
  await act(async () => update.resolve({}));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(onSuccess).not.toHaveBeenCalled();
});

it('切换目标丢弃旧详情，获取失败、错误标识、表达式缺失时不能保存，可重试', async () => {
  const stale = deferred<FactorDetail>();
  post
    .mockReturnValueOnce(stale.promise)
    .mockRejectedValueOnce(new Error('失败'))
    .mockResolvedValueOnce(a)
    .mockResolvedValueOnce({ ...b, expression: null })
    .mockResolvedValueOnce(b);
  const view = render(dialog(a));
  const signal = post.mock.calls[0][2];
  view.rerender(dialog(b));
  expect(signal?.aborted).toBe(true);
  await act(async () => stale.resolve(a));
  expect(await screen.findByText('加载因子详情失败')).toBeInTheDocument();
  for (let i = 0; i < 3; i++) {
    expect(screen.queryByText('保存')).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByText('重试'));
    });
  }
  expect(await screen.findByDisplayValue(b.name)).toBeDisabled();
  post.mockResolvedValueOnce({});
  await act(async () => {
    fireEvent.click(screen.getByText('保存'));
  });
  expect(onSuccess).toHaveBeenCalledOnce();
  expect(onClose).toHaveBeenCalledOnce();
});

it('表达式修改和目标切换均使迟到的试算结果失效', async () => {
  const pending = deferred<unknown>();
  const next = deferred<unknown>();
  const result = { tradeDate: '20260810', stats: { count: 1, nonNull: 1 }, samples: [] };
  post
    .mockReturnValueOnce(pending.promise)
    .mockReturnValueOnce(next.promise)
    .mockResolvedValueOnce(b);
  const view = render(dialog());
  change(expression(), 'close');
  fireEvent.click(screen.getByText('试算表达式'));
  change(expression(), 'open');
  fireEvent.click(screen.getByText('试算表达式'));
  await act(async () => pending.resolve(result));
  expect(screen.queryByText(/试算结果/)).toBeNull();
  view.rerender(dialog(b));
  await screen.findByDisplayValue(b.name);
  await act(async () => next.resolve(result));
  expect(screen.queryByText(/试算结果/)).toBeNull();
});
