import { expect, test } from '@playwright/test';
import { openApp, preview, switchMode } from './helpers.ts';

for (const mode of ['QRコード', 'バーコード', '2次元コード'] as const) {
  test(`${mode}: the preview stays reachable while scrolling`, async ({ page, isMobile }) => {
    await openApp(page);
    await switchMode(page, mode);
    await expect(preview(page)).toBeVisible();
    await page.mouse.wheel(0, 4000);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));

    const dock = page.getByRole('button', { name: 'プレビューを表示' });
    if (isMobile) {
      // Single column: the preview scrolls away and a compact copy docks under the ribbon.
      await expect(dock).toBeVisible();
      await dock.click();
      await expect(preview(page).locator('.canvas')).toBeInViewport();
      await expect(dock).toBeHidden();
    } else {
      // Two columns: the preview follows the page, and there is no dock.
      await expect(preview(page).locator('.canvas')).toBeInViewport();
      await expect(dock).toHaveCount(0);
    }
  });
}

test('no horizontal page scroll', async ({ page }) => {
  await openApp(page);
  for (const mode of ['QRコード', 'バーコード', '2次元コード'] as const) {
    await switchMode(page, mode);
    await expect(preview(page)).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, mode).toBeLessThanOrEqual(0);
  }
});

test('phones show the fields first, with a compact preview above them', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openApp(page, '/', 'simple');
  await expect(page.getByLabel('URL', { exact: true })).toBeInViewport();
  await expect(page.getByRole('button', { name: 'プレビューを表示' })).toBeVisible();
});

test('the less common content kinds are behind "More"', async ({ page }) => {
  await openApp(page);
  const group = page.getByRole('group', { name: '内容' });
  await expect(group.getByRole('button', { name: 'SMS' })).toHaveCount(0);
  await group.getByRole('button', { name: 'その他' }).click();
  await group.getByRole('button', { name: 'SMS' }).click();
  await group.getByRole('button', { name: '閉じる' }).click();
  // The selected kind stays visible after closing.
  await expect(group.getByRole('button', { name: 'SMS' })).toHaveAttribute('aria-pressed', 'true');
});
