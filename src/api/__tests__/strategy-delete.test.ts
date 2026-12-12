import { apiClient } from '../client';
import { deleteStrategy } from '../strategy';

vi.mock('../client', () => ({ apiClient: { post: vi.fn() } }));
it('策略阻止删除时返回关联计数，不重试强制删除', async () => {
  vi.mocked(apiClient.post).mockResolvedValueOnce({
    blocked: true,
    references: { backtestRuns: 2, tradingSignals: 3, signalActivations: 4 },
  });
  await expect(deleteStrategy({ id: 's1' })).rejects.toThrow(
    '仍关联 2 个回测、3 条信号、4 条激活记录'
  );
  expect(apiClient.post).toHaveBeenCalledOnce();
  expect(apiClient.post).toHaveBeenCalledWith('/api/strategies/delete', { id: 's1' });
});
it('允许删除时正确返回成功', async () => {
  vi.mocked(apiClient.post).mockResolvedValueOnce({ message: '删除成功' });
  await expect(deleteStrategy({ id: 's2' })).resolves.toEqual({ message: '删除成功' });
});
