import { preferredScrollBehavior } from '../scroll-behavior';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('系统偏好改变后，下次跳转立即停用平滑滚动', () => {
  const media = { matches: false };
  const matchMedia = vi.fn(() => media);
  vi.stubGlobal('matchMedia', matchMedia);
  expect(preferredScrollBehavior()).toBe('smooth');
  media.matches = true;
  expect(preferredScrollBehavior()).toBe('auto');
  expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
});
