import type { Page } from '@playwright/test';

import { expect } from '@playwright/test';

const timeout = 15_000;

export async function waitForPageReady(page: Page) {
  await page.waitForLoadState('domcontentloaded');
  await expect(page.getByRole('progressbar')).toHaveCount(0, { timeout });
}

export async function waitForSkeletonGone(page: Page) {
  await expect(page.locator('.MuiSkeleton-root:visible')).toHaveCount(0, { timeout });
}

/** 排除骨架屏和用单个合并单元格表示的空结果或错误。 */
export async function waitForTableData(page: Page) {
  const rows = page.locator('tbody tr:has(td:nth-child(2)):not(:has(.MuiSkeleton-root))');
  await expect(rows.first()).toBeVisible({ timeout });
}
