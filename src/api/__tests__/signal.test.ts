import { signalResponses } from 'src/mocks/signal-responses';

import { apiClient } from '../client';
import { getLatestSignals, compareSignalHistory } from '../signal';

vi.mock('../client', () => ({ apiClient: { post: vi.fn() } }));

it('最新信号状态归一，未知值不冒充正常', async () => {
  vi.mocked(apiClient.post).mockResolvedValueOnce([
    { status: 'STALE' },
    { status: 'OK' },
    { status: 'pending' },
    { status: 'unknown' },
  ]);
  expect((await getLatestSignals({ strategyId: 'test' })).map((s) => s.status)).toEqual([
    'stale',
    'ok',
    'pending',
    undefined,
  ]);
});

it('接收策略对比数组与标量信号数', async () => {
  const rows = [
    { strategyId: 'alpha', signalCount: 13, tradeDateCount: 2, aggregateStats: { total: 13 } },
  ];
  vi.mocked(apiClient.post).mockResolvedValueOnce(rows);
  expect(await compareSignalHistory({ strategyIds: ['alpha'] })).toEqual({ items: rows });
});

it('演示数据按用户所选窗口提供与服务端一致的单一收益和汇总', () => {
  const history = signalResponses['/api/signal/history'];
  const first = history({ forwardWindow: 1 });
  expect(first).toMatchObject({
    total: 3,
    aggregateStats: { total: 10, avgForwardReturn: expect.any(Number) },
  });
  expect(first).toHaveProperty('groups.0.signals.0.forwardReturn', 1.2);
  expect(history({ forwardWindow: 20 })).toHaveProperty('groups.0.signals.0.forwardReturn', null);
  expect(
    signalResponses['/api/signal/history/compare']({ strategyIds: ['strat-rotation'] })
  ).toMatchObject([{ signalCount: 7, aggregateStats: { total: 7 } }]);
});
