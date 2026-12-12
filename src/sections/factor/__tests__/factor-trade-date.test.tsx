import type { Dayjs } from 'dayjs';

import dayjs from 'dayjs';
import { act, screen } from '@testing-library/react';

import { factorApi } from 'src/api/factor';
import { deferred } from 'src/test/deferred';
import { renderWithProviders } from 'src/test/test-utils';

import { presetToRange } from '../advanced-analysis/utils';
import { FactorDetailParamsPanel } from '../factor-detail-params-panel';
import { FactorDetailCrossSectionTable } from '../factor-detail-cross-section-table';
import { shanghaiToday, defaultTradeDate, defaultAnalysisRange } from '../factor-trade-date';

vi.mock('src/api/factor', () => ({ factorApi: { values: vi.fn() } }));
vi.mock('src/components/date-picker', () => ({
  DatePicker: ({ onChange }: { onChange: (date: Dayjs | null) => void }) => (
    <>
      <button type="button" onClick={() => onChange(null)}>
        清空
      </button>
      <button type="button" onClick={() => onChange(dayjs('2026-10-05'))}>
        指定国庆日期
      </button>
    </>
  ),
}));

describe('因子日期', () => {
  afterEach(() => {
    vi.spyOn(Date, 'now').mockRestore();
    vi.mocked(factorApi.values).mockReset();
  });

  it.each([
    ['2026-10-05T11:00:00+08:00', '20261005', '20260930'],
    ['2026-08-09T11:00:00+08:00', '20260809', '20260807'],
    ['2026-08-10T00:01:00+08:00', '20260810', '20260810'],
  ])('详情区间、高级分析和截面默认均按上海交易日 %s', (instant, calendar, trading) => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse(instant));
    expect(shanghaiToday().format('YYYYMMDD')).toBe(calendar);
    expect(defaultTradeDate().format('YYYYMMDD')).toBe(trading);
    expect(defaultAnalysisRange().endDate).toBe(trading);
    expect(presetToRange('1M').end.format('YYYYMMDD')).toBe(trading);
  });

  it('截面清空时忽略上一笔请求，并保持手动选择的日期', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-10-05T11:00:00+08:00'));
    const pending = deferred<never>();
    vi.mocked(factorApi.values)
      .mockReturnValueOnce(pending.promise)
      .mockRejectedValueOnce(new Error('无数据'));
    const { user } = renderWithProviders(<FactorDetailCrossSectionTable factorName="roe" />);
    expect(factorApi.values).toHaveBeenCalledWith(
      expect.objectContaining({ tradeDate: '20260930' })
    );
    await user.click(screen.getByRole('button', { name: '清空' }));
    await act(async () => {
      pending.reject(new Error('过时错误'));
    });
    expect(screen.queryByText('过时错误')).not.toBeInTheDocument();
    expect(screen.getByText('请选择有效交易日期')).toBeInTheDocument();
    expect(factorApi.values).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: '指定国庆日期' }));
    expect(factorApi.values).toHaveBeenLastCalledWith(
      expect.objectContaining({ tradeDate: '20261005' })
    );
    expect(screen.getByText('无数据')).toBeInTheDocument();
  });

  it('分析区间清空后不允许提交空日期', () => {
    renderWithProviders(
      <FactorDetailParamsPanel
        value={{ startDate: '20260801', endDate: '' }}
        onChange={vi.fn()}
        onAnalyze={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: /开始分析/ })).toBeDisabled();
  });
});
