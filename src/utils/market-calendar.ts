// 上交所 2026 年休市安排 https://www.sse.com.cn/disclosure/dealinstruc/closed/
// 新年度日历未核实时，避免将工作日直接视作开市日。
const closures = new Set([
  '20260101',
  '20260102',
  '20260216',
  '20260217',
  '20260218',
  '20260219',
  '20260220',
  '20260223',
  '20260406',
  '20260501',
  '20260504',
  '20260505',
  '20260619',
  '20260925',
  '20261001',
  '20261002',
  '20261005',
  '20261006',
  '20261007',
]);

const shanghaiClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function getShanghaiMarketTime(instant: number | Date) {
  const parts = Object.fromEntries(
    shanghaiClock.formatToParts(instant).map(({ type, value }) => [type, value])
  );
  const minutes = Number(parts.hour) * 60 + Number(parts.minute);
  const tradeDate = parts.year + parts.month + parts.day;
  const weekend = parts.weekday === 'Sat' || parts.weekday === 'Sun';
  const isTradingDay = weekend ? false : parts.year === '2026' ? !closures.has(tradeDate) : null;
  return { tradeDate, minutes, isTradingDay };
}
