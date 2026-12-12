import { getShanghaiMarketTime } from 'src/utils/market-calendar';

export function marketSession(instant: Date): boolean | null {
  const { minutes, isTradingDay } = getShanghaiMarketTime(instant);
  if (!isTradingDay) return isTradingDay;
  return (
    (minutes >= 555 && minutes < 565) ||
    (minutes >= 570 && minutes < 690) ||
    (minutes >= 780 && minutes < 900)
  );
}
