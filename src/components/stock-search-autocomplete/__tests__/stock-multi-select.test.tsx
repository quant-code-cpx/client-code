import { useState } from 'react';
import { act, screen, fireEvent } from '@testing-library/react';

import { deferred } from 'src/test/deferred';
import { renderWithProviders } from 'src/test/test-utils';
import { createMockStockSearchItem } from 'src/test/factories/stock';

import { BacktestStockAutocomplete } from 'src/sections/backtest/backtest-stock-autocomplete';
import { NewsSecurityMultiSelect } from 'src/sections/news/components/news-security-multi-select';

const api = vi.hoisted(() => ({ stockApi: { list: vi.fn() }, searchStocks: vi.fn() }));
vi.mock('src/api/stock', () => api);

const a = createMockStockSearchItem({ name: '平安银行', tsCode: '000001.SZ' });
const b = createMockStockSearchItem({ name: '贵州茅台', tsCode: '600519.SH' });
function Form({ news, initial = [] }: { news: boolean; initial?: string[] }) {
  const [value, setValue] = useState(initial);
  return news ? (
    <NewsSecurityMultiSelect value={value} onChange={setValue} />
  ) : (
    <BacktestStockAutocomplete value={value} onChange={setValue} />
  );
}
describe.each([
  { news: true, label: '资讯', max: 20 },
  { news: false, label: '回测', max: 100 },
])('$label 股票多选', ({ news, max }) => {
  const load = news ? api.searchStocks : api.stockApi.list;
  beforeEach(() => {
    load.mockReset();
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => vi.useRealTimers());
  async function query(text: string) {
    await act(async () => screen.getByRole('combobox').focus());
    fireEvent.change(screen.getByRole('combobox'), { target: { value: text } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(301);
    });
  }
  it('连续输入只查最终关键词，旧响应与清空后响应失效', async () => {
    const first = deferred<{ items: (typeof a)[] }>();
    const late = deferred<{ items: (typeof a)[] }>();
    load
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce({ items: [b] })
      .mockReturnValueOnce(late.promise);
    const { user } = renderWithProviders(<Form news={news} />);
    await user.type(screen.getByRole('combobox'), '平');
    await query('平安');
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith(
      news ? { keyword: '平安', limit: 20 } : { keyword: '平安', pageSize: 20 }
    );
    await query('茅台');
    await act(async () => first.resolve({ items: [a] }));
    expect(screen.getByRole('option', { name: /贵州茅台/ })).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '贵州' } });
    expect(screen.queryByRole('option')).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(301);
    });
    await user.clear(screen.getByRole('combobox'));
    await act(async () => late.resolve({ items: [a] }));
    expect(screen.queryByRole('option')).toBeNull();
  });
  it('已选保持独立，查询失败后可重试', async () => {
    load
      .mockResolvedValueOnce({ items: [a] })
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ items: [b] });
    const { user } = renderWithProviders(<Form news={news} />);
    await query('平安');
    await user.click(screen.getByRole('option', { name: /平安银行/ }));
    await query('茅台');
    expect(screen.getByText(news ? '平安银行' : '000001.SZ')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '重试' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    await user.click(screen.getByRole('combobox'));
    expect(screen.getByRole('option', { name: /贵州茅台/ })).toBeInTheDocument();
  });
  it('达到股票上限禁用其它候选', async () => {
    load.mockResolvedValue({ items: [a] });
    renderWithProviders(
      <Form
        news={news}
        initial={Array.from({ length: max }, (_, i) => `600${String(i).padStart(3, '0')}.SH`)}
      />
    );
    await query('平安');
    expect(screen.getByRole('option', { name: /平安银行/ })).toHaveAttribute(
      'aria-disabled',
      'true'
    );
  });
});
