import dayjs from 'dayjs';

import { getShanghaiMarketTime } from 'src/utils/market-calendar';

// ----------------------------------------------------------------------
// 按上海时区回退已知休市日，未收录的年份仅跳过周末。
// ----------------------------------------------------------------------

export function defaultTradeDate(): dayjs.Dayjs {
  let instant = Date.now();
  let market = getShanghaiMarketTime(instant);
  while (market.isTradingDay === false) {
    instant -= 86_400_000;
    market = getShanghaiMarketTime(instant);
  }
  return dayjs(market.tradeDate);
}

export function shanghaiToday() {
  return dayjs(getShanghaiMarketTime(Date.now()).tradeDate);
}

export function defaultAnalysisRange() {
  const end = defaultTradeDate();
  return {
    startDate: end.subtract(250, 'day').format('YYYYMMDD'),
    endDate: end.format('YYYYMMDD'),
  };
}
