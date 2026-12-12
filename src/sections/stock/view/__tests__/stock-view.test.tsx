import type { StockListItem } from 'src/api/stock';

import { screen, waitFor } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';

import { StockView } from '../stock-view';
import { StockBulkActionBar } from '../../stock-bulk-action-bar';

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  fetchAreas: vi.fn(),
  fetchIndustries: vi.fn(),
}));

vi.mock('src/api/stock', () => ({ stockApi: { list: mocks.list } }));
vi.mock('src/api/screener', () => ({
  fetchAreas: mocks.fetchAreas,
  fetchIndustries: mocks.fetchIndustries,
}));
vi.mock('src/components/scrollbar', () => ({
  Scrollbar: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('../../screener-dialog', () => ({
  ScreenerDialog: ({ open }: { open: boolean }) => (open ? <div>选股器已打开</div> : null),
}));
vi.mock('src/components/stock-watchlist-batch-dialog', () => ({
  StockWatchlistBatchDialog: ({ open, tsCodes }: { open: boolean; tsCodes: string[] }) =>
    open ? <div>批量目标：{tsCodes.join(',')}</div> : null,
}));

const row: StockListItem = {
  tsCode: '600519.SH',
  symbol: '600519',
  name: '贵州茅台',
  fullname: '贵州茅台酒股份有限公司',
  exchange: 'SSE',
  currType: 'CNY',
  market: '主板',
  industry: '白酒',
  area: '贵州',
  listStatus: 'L',
  listDate: '20010827',
  latestTradeDate: '20260812',
  isHs: 'H',
  cnspell: 'gzmt',
  peTtm: 22,
  pb: 7,
  dvTtm: 3.2,
  totalMv: 178000000,
  circMv: 178000000,
  turnoverRate: 0.8,
  pctChg: 1.25,
  amount: 300000,
  close: 1420.5,
  vol: 120000,
};

describe('StockView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    mocks.list.mockResolvedValue({ page: 1, pageSize: 20, total: 45, items: [row] });
    mocks.fetchIndustries.mockResolvedValue({ industries: [{ name: '白酒', count: 10 }] });
    mocks.fetchAreas.mockResolvedValue({ areas: [{ name: '贵州', count: 10 }] });
  });

  it('首屏发送明确分页/排序 Body，展示金融数据与详情入口', async () => {
    renderWithProviders(<StockView />);

    expect(await screen.findByRole('link', { name: '贵州茅台' })).toHaveAttribute(
      'href',
      '/stock/detail?code=600519.SH'
    );
    expect(mocks.list).toHaveBeenCalledWith({
      page: 1,
      pageSize: 20,
      sortBy: 'totalMv',
      sortOrder: 'desc',
      listStatus: 'L',
      keyword: undefined,
      exchange: undefined,
      market: undefined,
      isHs: undefined,
    });
    expect(screen.getByText('+1.25%')).toBeInTheDocument();
    expect(screen.getByText('17800.00')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: '股票列表' })).toBeInTheDocument();
    const headers = screen.getAllByRole('columnheader').map((cell) => cell.textContent);
    expect(headers).toEqual([
      '',
      '股票名称/代码',
      '最新价',
      '涨跌幅',
      '行业',
      '总市值(亿)',
      '换手率',
      '成交额',
      '市盈率(TTM)',
      '市净率',
      '股息率(TTM)',
    ]);
    expect(window.localStorage.getItem('stock-list:columns:v1')).toBeNull();
  });

  it('保留旧版已保存列与顺序，主动重置后使用精简列，扩展列仍可开启', async () => {
    const key = 'stock-list:columns:v1';
    const saved = ['exchange', 'market', 'circMv', 'totalMv', 'close'];
    window.localStorage.setItem(key, JSON.stringify(saved));
    const { user } = renderWithProviders(<StockView />);
    await screen.findByText('贵州茅台');
    expect(screen.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      '',
      '股票名称/代码',
      '交易所',
      '板块',
      '流通市值(亿)',
      '总市值(亿)',
      '最新价',
    ]);
    expect(screen.getAllByText('17800.00')).toHaveLength(2);
    await user.click(screen.getByText('高股息'));
    await screen.findByText('贵州茅台');
    expect(window.localStorage.getItem(key)).toBe(JSON.stringify(saved));
    await user.click(screen.getByText('列配置'));
    await user.click(screen.getByText('重置'));
    const floating = screen.getByRole('checkbox', { name: '流通市值' });
    expect(floating).not.toBeChecked();
    await user.click(floating);
    expect(JSON.parse(window.localStorage.getItem(key)!)).toContain('circMv');
    expect(screen.getByText('流通市值(亿)')).toBeInTheDocument();
    expect(screen.queryByText('上交所')).toBeNull();
  });

  it('关键词防抖与快捷条件形成完整查询 Body，筛选变化重置到第一页', async () => {
    const { user } = renderWithProviders(<StockView />);
    await screen.findByText('贵州茅台');

    await user.type(screen.getByPlaceholderText('搜索代码 / 名称 / 拼音'), ' 茅台 ');
    await waitFor(
      () =>
        expect(mocks.list).toHaveBeenLastCalledWith(expect.objectContaining({ keyword: '茅台' })),
      { timeout: 1500 }
    );

    await user.click(screen.getByText('高流动性'));
    await user.click(screen.getByText('百亿以上'));
    await user.click(screen.getByText('高股息'));
    await waitFor(() =>
      expect(mocks.list).toHaveBeenLastCalledWith(
        expect.objectContaining({
          page: 1,
          minAmount: 100000,
          minTotalMv: 1000000,
          minDvTtm: 3,
        })
      )
    );

    await user.click(screen.getByText('清空全部'));
    await waitFor(() =>
      expect(mocks.list).toHaveBeenLastCalledWith(
        expect.not.objectContaining({ minAmount: expect.anything() })
      )
    );
  });

  it('排序、翻页和跨行选择会更新查询或批量目标', async () => {
    const { user } = renderWithProviders(<StockView />);
    await screen.findByText('贵州茅台');

    await user.click(screen.getByText('总市值(亿)'));
    await waitFor(() =>
      expect(mocks.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ sortBy: 'totalMv', sortOrder: 'asc', page: 1 })
      )
    );

    await user.click(screen.getByTitle('Go to next page'));
    await waitFor(() =>
      expect(mocks.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }))
    );

    await user.click(screen.getByRole('checkbox', { name: '选择 贵州茅台' }));
    expect(screen.getByText('已选 1 只')).toBeInTheDocument();
    await user.click(screen.getByText('加入自选股', { selector: 'button' }));
    expect(screen.getByText('批量目标：600519.SH')).toBeInTheDocument();
  });

  it('选股条件切换失败后隐藏旧数据和操作，快捷条件对应的指标前置', async () => {
    const { user } = renderWithProviders(<StockView />);
    await screen.findByText('贵州茅台');
    await user.click(screen.getByText('高股息'));
    await screen.findByText('贵州茅台');
    const headers = screen.getAllByRole('columnheader').map((el) => el.textContent);
    expect(headers.indexOf('股息率(TTM)')).toBeGreaterThan(0);
    expect(headers.indexOf('股息率(TTM)')).toBeLessThan(headers.indexOf('总市值(亿)'));
    await user.click(screen.getByRole('checkbox', { name: '选择 贵州茅台' }));
    mocks.list.mockRejectedValueOnce(new Error('新查询失败'));
    await user.click(screen.getByText('百亿以上'));
    await screen.findByText('新查询失败');
    expect(screen.queryByText('贵州茅台')).toBeNull();
    expect(screen.queryByText('已选 1 只')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('超过批量上限时禁用加入，减少到 50 只可继续', async () => {
    const onAddToWatchlist = vi.fn();
    const renderBar = (count: number) => (
      <StockBulkActionBar
        selectedCount={count}
        onAddToWatchlist={onAddToWatchlist}
        onClear={vi.fn()}
      />
    );
    const initial = renderWithProviders(renderBar(51));
    expect(screen.getByText(/每次最多加入 50 只/)).toBeInTheDocument();
    expect(screen.getByText('加入自选股', { selector: 'button' })).toBeDisabled();
    initial.unmount();
    const { user } = renderWithProviders(renderBar(50));
    await user.click(screen.getByText('加入自选股', { selector: 'button' }));
    expect(onAddToWatchlist).toHaveBeenCalledTimes(1);
  });

  it('列表失败时可重试；空结果支持清空筛选与进入选股器', async () => {
    mocks.list
      .mockRejectedValueOnce(new Error('股票列表服务不可用'))
      .mockResolvedValueOnce({ page: 1, pageSize: 20, total: 0, items: [] });
    const { user } = renderWithProviders(<StockView />);

    expect(await screen.findByRole('alert')).toHaveTextContent('股票列表服务不可用');
    expect(screen.queryByText('未找到匹配的股票')).toBeNull();
    await user.click(screen.getByRole('button', { name: '重试' }));
    expect(await screen.findByText('未找到匹配的股票')).toBeInTheDocument();
    expect(mocks.list).toHaveBeenCalledTimes(2);

    await user.click(screen.getByRole('button', { name: '打开选股器' }));
    expect(screen.getByText('选股器已打开')).toBeInTheDocument();
  });
});
