import { act, renderHook } from '@testing-library/react';

import { useLocalPresets } from '../use-local-presets';
import { LOCAL_PRESET_KEY, DEFAULT_TRADE_CONSTRAINTS } from '../screening-constants';

const auth = vi.hoisted(() => ({ userProfile: null as null | { id: number } }));
vi.mock('src/auth', () => ({ useAuth: () => auth }));

it('无用户时不写入，账号切换后同名因子预设独立保存', () => {
  const state = {
    tradeDate: '20260801',
    universe: '',
    conditions: [],
    sortBy: 'roe',
    sortOrder: 'desc' as const,
    sortMode: 'single' as const,
    tradeConstraints: DEFAULT_TRADE_CONSTRAINTS,
  };
  localStorage.clear();
  localStorage.setItem(LOCAL_PRESET_KEY, JSON.stringify([{ id: 'old', name: '旧预设', state }]));
  const { result, rerender } = renderHook(() => useLocalPresets());
  expect(result.current.presets).toEqual([]);
  expect(result.current.save('测试', state).ok).toBe(false);
  auth.userProfile = { id: 7 };
  rerender();
  act(() => {
    result.current.save('测试', state);
  });
  auth.userProfile = { id: 8 };
  rerender();
  expect(result.current.presets).toEqual([]);
  act(() => {
    result.current.save('测试', { ...state, tradeDate: '20260901' });
  });
  auth.userProfile = { id: 7 };
  rerender();
  expect(result.current.presets[0].state.tradeDate).toBe('20260801');
});
