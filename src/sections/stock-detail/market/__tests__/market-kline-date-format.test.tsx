import { render, screen, within, fireEvent } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';

import { MarketKlineTable } from '../market-kline-table';
import { MarketKlineLegend } from '../market-kline-legend';
import { normalizeTodayTimeline } from '../market-kline-data';

const bar = {
  timestamp: 1,
  tradeDate: '20260812',
  open: 10,
  high: 12,
  low: 9,
  close: 11,
  volume: 100,
  turnover: 1000,
};

describe('Market Kline 日期展示', () => {
  it('自动刷新和新增记录保留页码，缩减时夹至末页，换交易日回首页', () => {
    const bars = Array.from({ length: 80 }, (_, timestamp) => ({ ...bar, timestamp }));
    const table = (rows: typeof bars) => (
      <MarketKlineTable tsCode="000001.SZ" period="T" bars={rows} />
    );
    const { rerender } = render(table(bars));
    const nextPage = () => fireEvent.click(screen.getByRole('button', { name: /next page/i }));
    nextPage();
    expect(screen.getByText('51–80 / 80')).toBeInTheDocument();
    rerender(table([...bars, { ...bar, timestamp: 80 }]));
    expect(screen.getByText('51–81 / 81')).toBeInTheDocument();
    rerender(table(bars.slice(0, 25)));
    expect(screen.getAllByRole('row')).toHaveLength(26);
    rerender(table(bars));
    nextPage();
    rerender(table(bars.map((row) => ({ ...row, tradeDate: '20260813' }))));
    expect(screen.getByText('1–50 / 80')).toBeInTheDocument();
  });

  it('图例与行情表不直出八位交易日', () => {
    renderWithProviders(
      <>
        <MarketKlineLegend bar={bar} period="D" />
        <MarketKlineTable tsCode="000001.SZ" period="D" bars={[bar]} />
      </>
    );

    expect(screen.getAllByText('2026-08-12')).toHaveLength(2);
    expect(screen.queryByText('20260812')).not.toBeInTheDocument();
  });

  it('同一分钟的更正按最终累计量换算成手和千元', () => {
    const point = (time: string, volume: number) => ({
      time,
      timestamp: Date.parse('2026-07-17T' + time + ':00+08:00'),
      tz: 'Asia/Shanghai' as const,
      price: 10,
      avgPrice: 10,
      volume,
      amount: volume * 10,
    });
    const { bars } = normalizeTodayTimeline({
      code: 'sz000001',
      date: '20260717',
      timestamp: Date.UTC(2026, 6, 16, 16),
      tz: 'Asia/Shanghai',
      preClose: 10,
      data: [point('09:30', 1000), point('09:31', 1600), point('09:31', 1700)],
    });
    renderWithProviders(<MarketKlineTable tsCode="000001.SZ" period="T" bars={bars} />);
    const row = screen.getByRole('row', { name: /09:31/ });
    expect(
      within(row)
        .getAllByRole('cell')
        .slice(-2)
        .map((cell) => cell.textContent)
    ).toEqual(['7', '7']);
  });

  it('分时图例展示相对昨收的涨跌额和涨跌幅', () => {
    renderWithProviders(
      <MarketKlineLegend bar={{ ...bar, time: '15:30', preClose: 10, close: 10.5 }} period="T" />
    );

    expect(screen.getByText('+0.50')).toBeInTheDocument();
    expect(screen.getByText('+5.00%')).toBeInTheDocument();
  });
});
