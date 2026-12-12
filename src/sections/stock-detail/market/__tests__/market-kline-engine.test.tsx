import { useState } from 'react';
import { init } from 'klinecharts';
import { act, screen, within, waitFor, fireEvent } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';

import { MarketKlineChart } from '../market-kline-chart';

import type { MarketPeriod } from '../market-kline.types';

// 只替换画布绘制和网络。真实引擎负责周期切换、订阅和时间序列增量更新。
vi.mock('klinecharts', async (importOriginal) => {
  const engine = await importOriginal<{ init: typeof init }>();
  return { ...engine, init: vi.fn(engine.init) };
});
const { history, timeline } = vi.hoisted(() => ({ history: vi.fn(), timeline: vi.fn() }));
vi.mock('src/api/stock', () => ({ stockDetailApi: { chart: history } }));
vi.mock('stock-sdk', () => ({
  StockSDK: class {
    getTodayTimeline = timeline;
  },
}));

function Harness({ initial = 'T' }: { initial?: MarketPeriod }) {
  const [period, setPeriod] = useState<MarketPeriod>(initial);
  return (
    <>
      <button type="button" onClick={() => setPeriod('W')}>
        周线
      </button>
      <button type="button" onClick={() => setPeriod('T')}>
        分时
      </button>
      <MarketKlineChart
        tsCode="600519.SH"
        period={period}
        adjustType="qfq"
        mainIndicator="NONE"
        subIndicator="NONE"
        resetToken={0}
        retryToken={0}
        onRetry={vi.fn()}
      />
    </>
  );
}

function series(prices: number[], date = '2026-07-17') {
  return {
    date,
    preClose: 9,
    data: prices.map((price, i) => ({
      price,
      time: '10:0' + i,
      timestamp: Date.parse(date + 'T10:0' + i + ':00+08:00'),
      volume: 1000 * (i + 1),
      amount: 10000 * (i + 1),
    })),
  };
}

async function poll() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(15_000);
  });
}

function engineBars() {
  return vi.mocked(init).mock.results[0].value.getDataList();
}

let restoreCanvas: () => void;
beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
  vi.setSystemTime(new Date('2026-07-17T10:05:00+08:00'));
  const canvas = vi
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockImplementation(function mockCanvas(this: HTMLCanvasElement) {
      return new Proxy(
        {
          canvas: this,
          measureText: () => ({ width: 40 }),
          createLinearGradient: () => ({ addColorStop() {} }),
        },
        { get: (target, key) => Reflect.get(target, key) ?? (() => undefined) }
      ) as unknown as CanvasRenderingContext2D;
    });
  restoreCanvas = () => canvas.mockRestore();
  history.mockResolvedValue({
    items: [{ tradeDate: '20260717', open: 10, high: 11, low: 9, close: 10 }],
    hasMore: false,
  });
  timeline.mockResolvedValue(series([10]));
});

afterEach(() => {
  vi.useRealTimers();
  restoreCanvas();
});

it('日线切换周线、分时，每轮仅向对应来源发一次请求', async () => {
  renderWithProviders(<Harness initial="D" />);
  await screen.findByRole('table');
  fireEvent.click(screen.getByText('周线'));
  await waitFor(() =>
    expect(history).toHaveBeenCalledWith(expect.objectContaining({ period: 'W' }))
  );
  fireEvent.click(screen.getByText('分时'));
  await screen.findByText('10:00');
  expect(history.mock.calls.map(([body]) => body.period)).toEqual(['D', 'W']);
  expect(timeline).toHaveBeenCalledTimes(1);
  expect(init).toHaveBeenCalledTimes(1);
});

it('分时的预留横轴和十字线跳过午休，不把未交易时段显示为交易时间', async () => {
  renderWithProviders(<Harness />);
  await screen.findByText('10:00');
  const { formatDate } = vi.mocked(init).mock.results[0].value.getFormatter();
  const dateTimeFormat = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Shanghai',
    hour: '2-digit',
    minute: '2-digit',
  });
  const label = (time: string, type = 'xAxis') =>
    formatDate({
      dateTimeFormat,
      timestamp: Date.parse(`2026-07-17T${time}:00+08:00`),
      template: 'HH:mm',
      type,
    });
  expect(label('11:30')).toBe('11:30');
  expect(label('11:31')).toBe('13:00');
  expect(label('12:10', 'crosshair')).toBe('13:39');
  expect(label('14:01')).toBe('15:30');
  expect(label('14:02')).toBe('');
  expect(label('09:29')).toBe('');
  const afternoon = series([11]);
  afternoon.data[0].time = '13:01';
  afternoon.data[0].timestamp = Date.parse('2026-07-17T13:01:00+08:00');
  timeline.mockResolvedValueOnce(afternoon);
  await poll();
  expect(label('13:01')).toBe('13:01');
  expect(label('12:59')).toBe('11:30');
});

it('断流恢复后按顺序补齐各分钟，同步图例和表格并清除旧提示', async () => {
  renderWithProviders(<Harness />);
  await screen.findByText('10:00');
  timeline.mockRejectedValueOnce(new Error('网络中断'));
  await poll();
  expect(screen.getByText('网络中断')).toBeInTheDocument();
  timeline.mockResolvedValueOnce(series([10, 11, 12]));
  await poll();
  expect(engineBars()).toMatchObject([{ close: 10 }, { close: 11 }, { close: 12 }]);
  expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(4);
  expect(screen.getByText('2026-07-17 10:02')).toBeInTheDocument();
  expect(screen.queryByText('网络中断')).not.toBeInTheDocument();
  timeline.mockResolvedValueOnce(series([13, 11, 12]));
  await poll();
  expect(engineBars()).toMatchObject([{ close: 13 }, { close: 11 }, { close: 12 }]);
  timeline.mockResolvedValueOnce(series([14], '2026-07-20'));
  await poll();
  expect(engineBars()).toMatchObject([{ close: 14 }]);
  expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2);
  expect(screen.getByText('2026-07-20 10:00')).toBeInTheDocument();
  expect(timeline).toHaveBeenCalledTimes(5);
});

it('分时首载失败可自动恢复整批数据，不残留错误遮罩', async () => {
  timeline.mockRejectedValueOnce(new Error('首载失败'));
  renderWithProviders(<Harness />);
  await screen.findByText('首载失败');
  timeline.mockResolvedValueOnce(series([10, 11, 12]));
  await poll();
  expect(engineBars()).toHaveLength(3);
  expect(screen.queryByText('首载失败')).not.toBeInTheDocument();
  expect(screen.queryByText('重新加载')).not.toBeInTheDocument();
});

it('分时轮询不重叠，切回周线后旧轮询失败不覆盖新视图', async () => {
  renderWithProviders(<Harness />);
  await screen.findByText('10:00');
  let reject!: (reason: Error) => void;
  timeline.mockReturnValueOnce(
    new Promise((_, fail) => {
      reject = fail;
    })
  );
  await poll();
  await poll();
  expect(timeline).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByText('周线'));
  await screen.findByRole('table');
  await act(async () => {
    reject(new Error('旧错误'));
  });
  expect(screen.queryByText('旧错误')).not.toBeInTheDocument();
  await poll();
  expect(timeline).toHaveBeenCalledTimes(2);
});
