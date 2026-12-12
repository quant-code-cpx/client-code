import { marketSession } from '../market-session';

it.each([
  ['2026-01-02T02:00Z', false],
  ['2026-09-24T02:00Z', true],
  ['2026-10-05T02:00Z', false],
  ['2026-10-08T02:00Z', true],
  ['2026-10-08T06:59Z', true],
  ['2026-10-08T07:00Z', false],
  ['2027-01-01T02:00Z', null],
] as const)('交易时间按上海时区和已核实的休市日计算 %s', (time, expected) => {
  expect(marketSession(new Date(time))).toBe(expected);
});
