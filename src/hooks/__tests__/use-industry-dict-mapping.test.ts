import { act, waitFor, renderHook } from '@testing-library/react';

import { useIndustryDictMapping } from '../use-industry-dict-mapping';

const fetchMapping = vi.hoisted(() => vi.fn());
vi.mock('src/api/industry-dict', () => ({ fetchIndustryDictMapping: fetchMapping }));

it('行业字典只缓存成功响应，失败后可重新进入或原地重试，并区分成功空表', async () => {
  fetchMapping
    .mockRejectedValueOnce(new Error('网络中断'))
    .mockRejectedValueOnce(new Error('重试失败'))
    .mockResolvedValueOnce({ items: [], coverage: { total: 0 } });
  const first = renderHook(useIndustryDictMapping);
  await waitFor(() => expect(first.result.current.status).toBe('error'));
  first.unmount();

  const second = renderHook(useIndustryDictMapping);
  await waitFor(() => expect(second.result.current.status).toBe('error'));
  expect(fetchMapping).toHaveBeenCalledTimes(2);
  act(() => second.result.current.refetch());
  await waitFor(() => expect(second.result.current.status).toBe('success'));
  expect(second.result.current.items).toEqual([]);
  expect(second.result.current.indexes?.bySwCode.size).toBe(0);
  second.unmount();

  const third = renderHook(useIndustryDictMapping);
  expect(third.result.current.status).toBe('success');
  expect(fetchMapping).toHaveBeenCalledTimes(3);
});
