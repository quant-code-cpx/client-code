import { fetchSimpleQuote, fetchTodayTimeline } from '../stock-realtime';

const { quote, timeline, constructed } = vi.hoisted(() => ({
  quote: vi.fn(),
  timeline: vi.fn(),
  constructed: vi.fn(),
}));

vi.mock('stock-sdk', () => ({
  StockSDK: class {
    constructor() {
      constructed();
    }
    getSimpleQuotes = quote;
    getTodayTimeline = timeline;
  },
}));

it('无效代码不访问第三方，报价回退空值，分时明确报错', async () => {
  await expect(fetchSimpleQuote('invalid')).resolves.toBeNull();
  await expect(fetchTodayTimeline('invalid')).rejects.toThrow('无法识别股票代码');
  expect(quote).not.toHaveBeenCalled();
  expect(timeline).not.toHaveBeenCalled();
});

it('报价与分时共享懒加载客户端，使用对应交易所代码，保留原始数据与请求错误', async () => {
  quote.mockResolvedValueOnce([{ price: 11 }]).mockResolvedValueOnce([]);
  timeline
    .mockResolvedValueOnce({ data: [{ price: 12 }] })
    .mockRejectedValueOnce(new Error('断线'));
  await expect(
    Promise.all([fetchSimpleQuote('000001.SZ'), fetchTodayTimeline('600519.SH')])
  ).resolves.toEqual([{ price: 11 }, { data: [{ price: 12 }] }]);
  expect(quote).toHaveBeenCalledWith(['sz000001']);
  expect(timeline).toHaveBeenCalledWith('sh600519');
  expect(constructed).toHaveBeenCalledTimes(1);
  await expect(fetchSimpleQuote('000001.SZ')).resolves.toBeNull();
  await expect(fetchTodayTimeline('600519.SH')).rejects.toThrow('断线');
});
