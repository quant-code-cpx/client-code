import { act, renderHook } from '@testing-library/react';

import { fetchSimpleQuote } from 'src/api/stock-realtime';

import { useRealtimeQuote } from '../hooks/use-realtime-quote';

vi.mock('src/api/stock-realtime', () => ({ fetchSimpleQuote: vi.fn() }));

const request = vi.mocked(fetchSimpleQuote);

function quote(price: number) {
  return { price, change: 1, changePercent: 2 } as NonNullable<
    Awaited<ReturnType<typeof fetchSimpleQuote>>
  >;
}

async function at(time: string) {
  vi.setSystemTime(new Date('2026-12-11T' + time + '+08:00'));
  await act(async () => vi.advanceTimersByTimeAsync(5000).then(() => undefined));
}

describe('个股头部按上海交易时段轮询', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    request.mockReset().mockResolvedValue(quote(12));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ['09:26:00', '09:30:00'],
    ['12:30:00', '13:00:00'],
  ])('在 %s 打开，%s 自动恢复报价', async (before, opening) => {
    await at(before);
    const { result } = renderHook(() => useRealtimeQuote('600000.SH'));
    expect(request).not.toHaveBeenCalled();
    await at(opening);
    expect(request).toHaveBeenCalledWith('600000.SH');
    expect(result.current).toMatchObject({ isLive: true, session: 'open', quote: { price: 12 } });
  });

  it('跨午休清除上午报价，下午重新请求，收盘回到快照', async () => {
    request.mockResolvedValueOnce(quote(11));
    await at('11:29:00');
    const { result } = renderHook(() => useRealtimeQuote('600000.SH'));
    await act(async () => {});
    expect(result.current.quote?.price).toBe(11);
    await at('11:31:00');
    expect(result.current).toMatchObject({ session: 'lunch', quote: null, isLive: false });
    await at('13:03:00');
    expect(result.current).toMatchObject({ session: 'open', quote: { price: 12 }, isLive: true });
    await at('15:01:00');
    expect(result.current).toMatchObject({ session: 'closed', quote: null, isLive: false });
  });

  it.each(['2026-12-12', '2026-10-05'])(
    '%s 休市不请求，休眠后恢复到交易日立即取数',
    async (date) => {
      vi.setSystemTime(new Date(date + 'T10:00:00+08:00'));
      const { result } = renderHook(() => useRealtimeQuote('600000.SH'));
      expect(result.current.session).toBe('closed');
      expect(request).not.toHaveBeenCalled();
      vi.setSystemTime(new Date('2026-12-14T10:00:00+08:00'));
      await act(async () => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
      expect(request).toHaveBeenCalledTimes(1);
      expect(result.current).toMatchObject({ session: 'open', isLive: true });
    }
  );

  it('遇到慢请求不重叠轮询，换股后丢弃原请求的迟到结果', async () => {
    let finish!: (q: ReturnType<typeof quote>) => void;
    request.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        })
    );
    await at('10:15:00');
    const { result, rerender } = renderHook((code) => useRealtimeQuote(code), {
      initialProps: '600000.SH',
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(request).toHaveBeenCalledTimes(1);
    rerender('000001.SZ');
    await act(async () => {
      finish(quote(11));
    });
    expect(result.current.quote?.price).toBe(12);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('请求连续失败会保留最后报价并提示延迟，恢复后清除标记', async () => {
    request.mockResolvedValueOnce(quote(11)).mockRejectedValue(new Error('暂时断网'));
    await at('10:15:00');
    const { result } = renderHook(() => useRealtimeQuote('600000.SH'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(40_000);
    });
    expect(result.current).toMatchObject({ isStale: true, quote: { price: 11 } });
    request.mockResolvedValue(quote(12));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(result.current).toMatchObject({ isStale: false, quote: { price: 12 } });
  });
});
