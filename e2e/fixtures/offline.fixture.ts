import type { Page } from '@playwright/test';

import { expect, test as base } from '@playwright/test';

export type OfflineApi = Map<string, (body: Record<string, unknown>) => unknown>;

export const test = base.extend<{ api: OfflineApi }>({
  api: [
    async ({ context, page, baseURL }, use) => {
      if (!baseURL) throw new Error('离线用例需要配置前端地址');
      const origin = new URL(baseURL).origin;
      const errors: string[] = [];
      const api: OfflineApi = new Map();
      api.set('/api/auth/refresh', () => ({ accessToken: 'offline', mustChangePassword: false }));
      api.set('/api/user/profile/detail', () => ({
        id: 7,
        account: 'fixture',
        nickname: '测试用户',
        email: null,
        wechat: null,
        role: 'USER',
        status: 'ACTIVE',
        backtestQuota: 10,
        watchlistLimit: 10,
        createdAt: '2026-12-10T15:00:00Z',
      }));
      api.set('/api/notification/unread-count', () => ({ count: 0 }));
      api.set('/api/notification/list', () => ({ items: [], total: 0 }));
      page.on('pageerror', (error) => errors.push(error.message));
      await context.routeWebSocket('**/*', () => {});
      await context.route('**/*', async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        if (!url.pathname.startsWith('/api/')) {
          if (url.origin === origin) return route.continue();
          return route.abort();
        }
        const handler = api.get(url.pathname);
        if (request.method() !== 'POST' || !handler) {
          errors.push(request.method() + ' ' + url.pathname);
          return route.fulfill({ status: 404, json: { code: 404, message: '未登记的离线请求' } });
        }
        const data = await handler(request.postData() ? request.postDataJSON() : {});
        return route.fulfill({ json: { code: 0, data, message: '' } });
      });
      await use(api);
      expect(errors, '页面异常或未登记的离线请求').toEqual([]);
    },
    { auto: true },
  ],
});

/** 在操作前注册监听，避免快速响应丢失。 */
export async function expectPost(page: Page, path: string, action: () => Promise<unknown>) {
  const [request] = await Promise.all([
    page.waitForRequest((req) => new URL(req.url()).pathname === path && req.method() === 'POST'),
    action(),
  ]);
  return request.postDataJSON() as Record<string, unknown>;
}

export { expect };
