/** 在用户触发滚动时读取当前偏好，避免保存已过期的系统设置。 */
export function preferredScrollBehavior(): 'auto' | 'smooth' {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}
