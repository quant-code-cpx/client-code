import { apiClient } from '../client';
import { fetchInstitutionalHoldings } from '../fund';

vi.mock('../client', () => ({ apiClient: { post: vi.fn() } }));

it('按股票代码取机构持仓，元与股转为万元与万股，百分数和空值保持不变', async () => {
  vi.mocked(apiClient.post).mockResolvedValueOnce([
    {
      symbol: '600519.SH',
      end_date: '20260630',
      fund_count: 2,
      holders: [
        {
          ts_code: '510300.SH',
          fund_name: '基金甲',
          mkv: 12000,
          amount: 35000,
          stk_mkv_ratio: 1.5,
        },
        { ts_code: '510500.SH', fund_name: null, mkv: null, amount: null, stk_mkv_ratio: null },
      ],
    },
  ]);
  const result = await fetchInstitutionalHoldings('600519.SH');
  expect(apiClient.post).toHaveBeenCalledWith('/api/fund/institutional-summary', {
    symbol: '600519.SH',
  });
  expect(result[0]).toMatchObject({
    fundCode: '510300.SH',
    marketValue: 1.2,
    holdVolume: 3.5,
    navPercent: 1.5,
    endDate: '20260630',
  });
  expect(result[1]).toMatchObject({ marketValue: null, holdVolume: null, navPercent: null });
});
