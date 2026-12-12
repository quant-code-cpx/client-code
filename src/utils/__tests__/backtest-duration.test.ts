import { getRunDuration, formatRunDuration } from '../backtest-duration';

const start = '2026-01-02T02:00:00.000Z';
const sampledAt = Date.parse(start) + 70_000;
const run = { createdAt: start, status: 'RUNNING', completedAt: null };

it('同一采样时间优先相信明确的零秒，运行中可从创建时间或开始时间计时', () => {
  expect(getRunDuration({ ...run, durationSeconds: 0 }, sampledAt)).toBe(0);
  expect(getRunDuration(run, sampledAt)).toBe(70);
  expect(getRunDuration({ ...run, startedAt: '2026-01-02T02:00:10.000Z' }, sampledAt)).toBe(60);
  expect(
    getRunDuration(
      { ...run, status: 'COMPLETED', completedAt: '2026-01-02T02:00:02.600Z' },
      sampledAt
    )
  ).toBe(3);
});

it('待运行、终态缺结束时间和无效时间不按运行中估算', () => {
  expect(getRunDuration({ ...run, status: 'QUEUED' }, sampledAt)).toBeNull();
  expect(getRunDuration({ ...run, status: 'COMPLETED' }, sampledAt)).toBeNull();
  expect(getRunDuration({ ...run, startedAt: 'bad' }, sampledAt)).toBeNull();
  expect(getRunDuration({ ...run, completedAt: 'bad' }, sampledAt)).toBeNull();
  expect(getRunDuration(run, Date.parse(start) - 100)).toBeNull();
});

it('在整分钟、整小时边界切换展示单位，保留零值和缺失语义', () => {
  expect([null, 0, 59, 60, 3600].map(formatRunDuration)).toEqual([
    '—',
    '0s',
    '59s',
    '1min',
    '1.0h',
  ]);
});
