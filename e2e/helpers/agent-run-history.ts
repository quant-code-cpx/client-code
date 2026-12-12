import type { Page } from '@playwright/test';

export async function mockRunReadModels(page: Page): Promise<void> {
  await page.route('**/api/agent/runs/events/list', (route) =>
    route.fulfill({ json: { code: 0, data: { items: [], nextAfterSequence: null }, message: '' } })
  );
  await page.route('**/api/agent/runs/tool-calls/list', (route) =>
    route.fulfill({
      json: { code: 0, data: { items: [], nextCursor: null, payloadIncluded: false }, message: '' },
    })
  );
}
