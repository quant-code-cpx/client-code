import type { ReactNode } from 'react';
import type { WatchlistStock, WatchlistOverviewItem } from 'src/api/watchlist';

import { act, screen, waitFor } from '@testing-library/react';

import { deferred } from 'src/test/deferred';
import { renderWithProviders } from 'src/test/test-utils';

const { mockGetWatchlistStocks, mockGetWatchlistSummary, mockGetWatchlistOverview } = vi.hoisted(
  () => ({
    mockGetWatchlistStocks: vi.fn(),
    mockGetWatchlistSummary: vi.fn(),
    mockGetWatchlistOverview: vi.fn(),
  })
);

vi.mock('src/auth', () => ({ useAuth: () => ({ userProfile: { watchlistLimit: 10 } }) }));
vi.mock('src/api/watchlist', () => ({
  deleteWatchlist: vi.fn(),
  getWatchlistStocks: mockGetWatchlistStocks,
  getWatchlistSummary: mockGetWatchlistSummary,
  getWatchlistOverview: mockGetWatchlistOverview,
}));
vi.mock('src/layouts/dashboard', () => ({
  DashboardContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('src/components/iconify', () => ({ Iconify: () => null }));

vi.mock('src/sections/watchlist/watchlist-health-bar', () => ({
  WatchlistHealthBar: () => null,
}));
vi.mock('src/sections/watchlist/watchlist-overview-cards', () => ({
  WatchlistOverviewCards: ({
    watchlists,
    onSelect,
    onEdit,
    onDelete,
  }: {
    watchlists: WatchlistOverviewItem[];
    onSelect: (id: number) => void;
    onDelete: (item: WatchlistOverviewItem) => void;
    onEdit: (item: WatchlistOverviewItem) => void;
  }) => (
    <div>
      <button type="button" onClick={() => onEdit(watchlists[1])}>
        修改分组
      </button>
      <button type="button" onClick={() => onDelete(watchlists[0])}>
        请求删除
      </button>
      <span>
        默认组
        {watchlists
          .filter((w) => w.isDefault)
          .map((w) => w.name)
          .join(',')}
      </span>
      {watchlists.map((watchlist) => (
        <button key={watchlist.id} type="button" onClick={() => onSelect(watchlist.id)}>
          {watchlist.name}
        </button>
      ))}
    </div>
  ),
}));
vi.mock('src/sections/watchlist/watchlist-detail-panel', () => ({
  WatchlistDetailPanel: ({
    watchlist,
    stocks,
    stocksLoading,
    onReorderStocks,
    onRemoveStock,
  }: {
    watchlist: WatchlistOverviewItem;
    stocks: WatchlistStock[];
    stocksLoading: boolean;
    onReorderStocks: (next: WatchlistStock[], expected: WatchlistStock[]) => void;
    onRemoveStock: (id: number) => void;
  }) => (
    <div data-testid="stocks-panel">
      {watchlist.name}:{stocksLoading ? 'loading' : 'idle'}:
      {stocks.map((stock) => stock.tsCode).join(',')}
      <button
        type="button"
        onClick={() => {
          const next = [...stocks].reverse();
          onReorderStocks(next, stocks);
          rollback = () => onReorderStocks(stocks, next);
        }}
      >
        排序
      </button>
      <button type="button" onClick={() => onRemoveStock(stocks[0].id)}>
        移除
      </button>
      <span>上涨{watchlist.summary?.upCount}</span>
    </div>
  ),
}));
vi.mock('src/sections/watchlist/watchlist-edit-dialog', () => ({
  WatchlistEditDialog: ({
    watchlist,
    onSuccess,
  }: {
    watchlist: WatchlistOverviewItem | null;
    onSuccess: (item: WatchlistOverviewItem) => void;
  }) =>
    watchlist ? (
      <button type="button" onClick={() => onSuccess({ ...watchlist, isDefault: true })}>
        设为默认
      </button>
    ) : null,
}));
vi.mock('src/sections/watchlist/watchlist-create-dialog', () => ({
  WatchlistCreateDialog: () => null,
}));
vi.mock('src/sections/watchlist/watchlist-add-stock-dialog', () => ({
  WatchlistAddStockDialog: () => null,
}));

import { WatchlistView } from '../watchlist-view';

let rollback: () => void;

function watchlistFixture(id: number, name: string, isDefault = false): WatchlistOverviewItem {
  return {
    id,
    name,
    isDefault,
    description: null,
    sortOrder: id,
    createdAt: '2026-08-10T00:00:00.000Z',
    updatedAt: '2026-08-10T00:00:00.000Z',
    summary: {
      stockCount: 1,
      upCount: 0,
      downCount: 0,
      flatCount: 1,
      avgPctChg: 0,
      totalMv: 0,
    },
  };
}

function stockFixture(id: number, tsCode: string): WatchlistStock {
  return {
    id,
    tsCode,
    notes: null,
    tags: [],
    targetPrice: null,
    sortOrder: id,
    addedAt: '2026-08-10T00:00:00.000Z',
    updatedAt: '2026-08-10T00:00:00.000Z',
    quote: null,
  };
}

describe('WatchlistView stock request coordination', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  it('设为默认清除旧星标，删除前明示组级预警影响并可前往查看', async () => {
    mockGetWatchlistOverview.mockResolvedValue({
      watchlists: [watchlistFixture(1, 'A', true), watchlistFixture(2, 'B')],
    });
    mockGetWatchlistStocks.mockResolvedValueOnce({ stocks: [] });
    const { user } = renderWithProviders(<WatchlistView />);
    await screen.findByText('默认组A');
    await user.click(screen.getByText('修改分组'));
    await user.click(screen.getByText('设为默认'));
    expect(screen.getByText('默认组B')).toBeInTheDocument();
    await user.click(screen.getByText('请求删除'));
    expect(screen.getByRole('dialog')).toHaveTextContent(/价格预警.*启用和暂停.*一并删除/);
    expect(screen.getByRole('link', { name: '查看价格预警' })).toHaveAttribute(
      'href',
      '/alert/price-rules'
    );
    await user.click(screen.getByText('取消'));
  });

  it('概览摘要缺失时，删除提示仍显示顶层 stockCount', async () => {
    mockGetWatchlistOverview.mockResolvedValue({
      watchlists: [
        {
          id: 1,
          name: 'A',
          description: null,
          isDefault: true,
          sortOrder: 1,
          stockCount: 3,
          summary: null,
        },
      ],
    });
    mockGetWatchlistStocks.mockResolvedValue({ stocks: [] });
    mockGetWatchlistSummary.mockRejectedValueOnce(new Error('无摘要'));
    const { user } = renderWithProviders(<WatchlistView />);
    await user.click(await screen.findByText('请求删除'));
    expect(screen.getByRole('dialog')).toHaveTextContent('共 3 只');
  });

  it('旧组排序失效不会覆盖新组，移除后刷新摘要', async () => {
    const second = watchlistFixture(2, '第二组');
    second.summary!.upCount = 1;
    mockGetWatchlistOverview.mockResolvedValue({
      watchlists: [watchlistFixture(1, '第一组', true), second],
    });
    mockGetWatchlistStocks
      .mockResolvedValueOnce({ stocks: [stockFixture(1, 'ABC'), stockFixture(2, 'DEF')] })
      .mockResolvedValueOnce({ stocks: [stockFixture(3, 'XYZ')] });
    mockGetWatchlistSummary.mockResolvedValueOnce({
      ...second.summary,
      stockCount: 0,
      upCount: 0,
      avgPctChg: null,
    });
    const { user } = renderWithProviders(<WatchlistView />);
    await screen.findByText(/ABC,DEF/);
    await user.click(screen.getByText('排序'));
    await screen.findByText(/DEF,ABC/);
    await user.click(screen.getByText('第二组'));
    await screen.findByText(/XYZ/);
    act(() => rollback());
    expect(screen.getByTestId('stocks-panel')).toHaveTextContent('第二组:idle:XYZ');
    await user.click(screen.getByText('移除'));
    await screen.findByText('上涨0');
    expect(mockGetWatchlistSummary).toHaveBeenCalledWith(2);
  });

  it('切组后忽略旧组响应，且旧请求完成不能提前结束当前 loading', async () => {
    const firstStocks = deferred<{ stocks: WatchlistStock[] }>();
    const secondStocks = deferred<{ stocks: WatchlistStock[] }>();
    mockGetWatchlistOverview.mockResolvedValue({
      watchlists: [watchlistFixture(1, '第一组', true), watchlistFixture(2, '第二组')],
    });
    mockGetWatchlistStocks
      .mockReturnValueOnce(firstStocks.promise)
      .mockReturnValueOnce(secondStocks.promise);
    const { user } = renderWithProviders(<WatchlistView />);

    await waitFor(() => expect(mockGetWatchlistStocks).toHaveBeenCalledWith(1));
    await user.click(screen.getByRole('button', { name: '第二组' }));
    await waitFor(() => expect(mockGetWatchlistStocks).toHaveBeenCalledWith(2));

    await act(async () => {
      firstStocks.resolve({ stocks: [stockFixture(1, '000001.SZ')] });
      await firstStocks.promise;
    });
    expect(screen.getByTestId('stocks-panel')).toHaveTextContent('第二组:loading:');
    expect(screen.getByTestId('stocks-panel')).not.toHaveTextContent('000001.SZ');

    await act(async () => {
      secondStocks.resolve({ stocks: [stockFixture(2, '600000.SH')] });
      await secondStocks.promise;
    });
    await waitFor(() =>
      expect(screen.getByTestId('stocks-panel')).toHaveTextContent('第二组:idle:600000.SH')
    );
    expect(mockGetWatchlistStocks).toHaveBeenCalledTimes(2);
  });
});
