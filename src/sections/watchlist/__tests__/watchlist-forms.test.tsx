import type { Watchlist, WatchlistStock } from 'src/api/watchlist';

import { act, screen, fireEvent } from '@testing-library/react';

import { deferred } from 'src/test/deferred';
import { render } from 'src/test/test-utils';
import { addStock, updateStock, createWatchlist, updateWatchlist } from 'src/api/watchlist';

import { WatchlistEditDialog } from '../watchlist-edit-dialog';
import { WatchlistCreateDialog } from '../watchlist-create-dialog';
import { WatchlistAddStockDialog } from '../watchlist-add-stock-dialog';
import { WatchlistEditStockDialog } from '../watchlist-edit-stock-dialog';

vi.mock('src/api/watchlist', () => ({
  createWatchlist: vi.fn(),
  updateWatchlist: vi.fn(),
  addStock: vi.fn(),
  updateStock: vi.fn(),
}));
vi.mock('src/components/stock-search-autocomplete', () => ({
  StockSearchAutocomplete: ({ onChange }: { onChange: (stock: { tsCode: string }) => void }) => (
    <button type="button" onClick={() => onChange({ tsCode: '000001.SZ' })}>
      选中股票
    </button>
  ),
}));

const group: Watchlist = {
  id: 1,
  name: '示例分组',
  description: '原说明',
  isDefault: true,
  sortOrder: 1,
  createdAt: '',
  updatedAt: '',
};
const stock: WatchlistStock = {
  id: 3,
  tsCode: '000001.SZ',
  notes: '备注内容',
  tags: ['原标签'],
  targetPrice: 0,
  sortOrder: 1,
  addedAt: '',
  updatedAt: '',
  quote: null,
};
const props = { onClose: vi.fn(), onSuccess: vi.fn(), open: true };
function change(name: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(name), { target: { value } });
}
const click = async (text: string) =>
  act(async () => {
    fireEvent.click(screen.getByText(text));
  });

beforeEach(() => vi.clearAllMocks());

it('新建自选组拒绝空名、限制名称和描述长度，空描述省略', async () => {
  const view = render(<WatchlistCreateDialog {...props} />);
  change(/^名称/, '   ');
  await click('创建');
  expect(createWatchlist).not.toHaveBeenCalled();
  change(/^名称/, '量'.repeat(51));
  change(/^描述/, '测'.repeat(201));
  expect(screen.getByLabelText(/^名称/)).toHaveValue('量'.repeat(50));
  expect(screen.getByLabelText(/^描述/)).toHaveValue('测'.repeat(200));
  await click('创建');
  expect(createWatchlist).toHaveBeenCalledWith({
    name: '量'.repeat(50),
    description: '测'.repeat(200),
    isDefault: false,
  });
  view.rerender(<WatchlistCreateDialog {...props} open={false} />);
  view.rerender(<WatchlistCreateDialog {...props} />);
  expect(screen.getByLabelText(/^名称/)).toHaveValue('');
  change(/^名称/, '  测试 ');
  await click('创建');
  expect(vi.mocked(createWatchlist).mock.calls[1][0]).toStrictEqual({
    name: '测试',
    isDefault: false,
  });
});

it('提交中不响应 Esc、遮罩、取消和重复保存，切换记录后忽略旧响应', async () => {
  const pending = deferred<Watchlist>();
  vi.mocked(updateWatchlist).mockReturnValueOnce(pending.promise);
  const view = render(<WatchlistEditDialog {...props} watchlist={group} />);
  change(/^描述/, '');
  await click('保存');
  const paper = screen.getByRole('dialog');
  fireEvent.keyDown(paper, { key: 'Escape' });
  const outside = paper.parentElement!;
  fireEvent.mouseDown(outside);
  fireEvent.click(outside);
  fireEvent.click(screen.getByText('取消'));
  expect(screen.getByText('取消')).toBeDisabled();
  await click('保存');
  expect(updateWatchlist).toHaveBeenCalledOnce();
  expect(updateWatchlist).toHaveBeenCalledWith({
    id: 1,
    name: group.name,
    isDefault: true,
    description: null,
  });
  expect(props.onClose).not.toHaveBeenCalled();
  view.rerender(<WatchlistEditDialog {...props} watchlist={{ ...group, id: 2, name: '第二组' }} />);
  change(/^名称/, '未提交');
  await act(async () => pending.resolve(group));
  expect(props.onClose).not.toHaveBeenCalled();
  expect(props.onSuccess).not.toHaveBeenCalled();
  expect(screen.getByLabelText(/^名称/)).toHaveValue('未提交');
});

it('新建股票的空字段不提交，标签去空白并保留真实 0，校验目标价、标签与备注', async () => {
  render(<WatchlistAddStockDialog {...props} watchlistId={1} />);
  await click('添加');
  expect(addStock).not.toHaveBeenCalled();
  await click('选中股票');
  await click('添加');
  expect(vi.mocked(addStock).mock.calls[0][0]).toStrictEqual({
    watchlistId: 1,
    tsCode: '000001.SZ',
  });
  change(/^目标价/, '-2');
  await click('添加');
  expect(screen.getByText(/非负目标价/)).toBeInTheDocument();
  change(/^目标价/, '0');
  change(/^标签/, 'a,'.repeat(11));
  await click('添加');
  expect(screen.getByText(/最多填写 10 个标签/)).toBeInTheDocument();
  change(/^标签/, 'a'.repeat(31));
  await click('添加');
  expect(screen.getByText(/最多填写 10 个标签/)).toBeInTheDocument();
  change(/^标签/, ' 甲，乙 , , 丙 ,');
  change(/^备注/, 'a'.repeat(501));
  await click('添加');
  expect(screen.getByText(/备注不能超过/)).toBeInTheDocument();
  change(/^备注/, ' 演示 ');
  await click('添加');
  expect(addStock).toHaveBeenCalledTimes(2);
  expect(addStock).toHaveBeenLastCalledWith({
    watchlistId: 1,
    tsCode: '000001.SZ',
    tags: ['甲', '乙', '丙'],
    notes: '演示',
    targetPrice: 0,
  });
});

it('编辑股票失败后保留当前输入，关闭后重开读取服务端快照，清空时显式提交 null 和空数组', async () => {
  vi.mocked(updateStock).mockRejectedValueOnce(new Error('保存失败'));
  const dialog = (open = true) => (
    <WatchlistEditStockDialog {...props} open={open} watchlistId={1} stock={stock} />
  );
  const view = render(dialog());
  expect(screen.getByLabelText(/^目标价/)).toHaveValue(0);
  change(/^备注/, '');
  change(/^标签/, '');
  change(/^目标价/, '');
  await click('保存');
  expect(updateStock).toHaveBeenCalledWith({
    watchlistId: 1,
    stockId: 3,
    targetPrice: null,
    tags: [],
    notes: null,
  });
  expect(screen.getByText('保存失败')).toBeInTheDocument();
  expect(screen.getByLabelText(/^备注/)).toHaveValue('');
  expect(screen.getByText('取消')).toBeEnabled();
  view.rerender(dialog(false));
  view.rerender(dialog());
  expect(screen.getByLabelText(/^目标价/)).toHaveValue(0);
  expect(screen.getByLabelText(/^备注/)).toHaveValue('备注内容');
  expect(screen.getByLabelText(/^标签/)).toHaveValue('原标签');
});
