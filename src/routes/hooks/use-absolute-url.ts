import { useCallback } from 'react';
import { useHref } from 'react-router';

/** 将应用内路径转为可复制的绝对链接，保留路由的部署前缀。 */
export function useAbsoluteUrl() {
  const basePath = useHref('/');
  return useCallback(
    (path: string) =>
      new URL(
        path.replace(/^\/+/, ''),
        new URL(basePath.replace(/\/?$/, '/'), window.location.origin)
      ).href,
    [basePath]
  );
}
