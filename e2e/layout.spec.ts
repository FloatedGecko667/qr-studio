import { expect, test } from '@playwright/test';
import { openApp, openTab, preview, selectKind, switchMode } from './helpers.ts';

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

test('the painted code follows the symbol size before it is repainted', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1100 });
  await openApp(page, '/', 'simple');
  const symbol = preview(page).locator('.symbol');
  await expect(symbol.locator('canvas')).toBeVisible();
  const before = (await symbol.boundingBox())!.width;
  // Hold every repaint, as on a slow device, then shrink the symbol.
  await page.evaluate(() => {
    HTMLImageElement.prototype.decode = () => new Promise<void>(() => {});
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect.poll(async () => (await symbol.boundingBox())!.width).toBeLessThan(before);
  const box = (await symbol.boundingBox())!;
  const painted = (await symbol.locator('canvas').boundingBox())!;
  expect(Math.abs(painted.width - box.width)).toBeLessThan(1);
  expect(Math.abs(painted.height - box.height)).toBeLessThan(1);
});

test('phones fold the settings cards and remember which are open', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openApp(page, '/', 'detailed', []);
  const card = page.getByRole('region', { name: 'シンボル' });
  const heading = card.getByRole('button', { name: 'シンボル' });
  await expect(heading).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByLabel('型番')).toHaveCount(0);
  await heading.click();
  await expect(page.getByLabel('型番')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('型番')).toBeVisible();
  // Wider screens show every card without folding.
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByRole('region', { name: '容量テーブル' }).getByRole('table')).toBeVisible();
  await expect(heading).toHaveCount(0);
});

test('phones save straight from the compact preview', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openApp(page, '/', 'simple');
  const url = page.getByLabel('URL', { exact: true });
  const save = page.getByRole('button', { name: '保存', exact: true });
  await url.fill('');
  await expect(save).toBeDisabled();
  await url.fill('https://example.com/dock');
  await expect(save).toBeEnabled();
  const download = page.waitForEvent('download');
  await save.click();
  expect((await download).suggestedFilename()).toBe('qr-example.com-dock.png');
});

test('the code types are ordered QR, 2D, barcode', async ({ page }) => {
  await openApp(page);
  await expect(page.getByRole('group', { name: 'コードの種類' }).getByRole('button')).toHaveText(['QRコード', '2次元コード', 'バーコード']);
});

test('phones show the trust line on the first visit only', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openApp(page, '/', 'simple');
  const trust = page.getByText('登録不要・透かしなし');
  await expect(trust).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('URL', { exact: true })).toBeVisible();
  await expect(trust).toBeHidden();
});

test('touch screens get larger targets', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'touch only');
  await openApp(page);
  for (const name of ['URL', 'くわしく', '元に戻す']) {
    const box = await page.getByRole('main').getByRole('button', { name, exact: true }).first().boundingBox();
    expect(box!.height, name).toBeGreaterThanOrEqual(43.5);
  }
});

test('an empty history leads back to the generator', async ({ page }) => {
  await openApp(page);
  await openTab(page, '履歴');
  await expect(page.getByText('「くわしく」表示で「履歴に保存」を押すと')).toBeVisible();
  await page.getByRole('button', { name: '生成画面へ' }).click();
  await expect(preview(page)).toBeVisible();
});

test('the simple view shows the length without bits, and warns when it is too long', async ({ page }) => {
  await openApp(page, '/', 'simple');
  await expect(page.getByText('文字数 19')).toBeVisible();
  await expect(page.getByRole('meter')).toHaveCount(0);
  await selectKind(page, 'テキスト');
  await page.getByRole('main').getByRole('textbox').first().fill('あ'.repeat(30_000));
  await expect(page.getByText('文字数が多すぎます')).toBeVisible();
});

test('touch screens use 16px text in fields so that iOS does not zoom', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'touch only');
  await openApp(page);
  for (const mode of ['QRコード', 'バーコード', '2次元コード'] as const) {
    await switchMode(page, mode);
    await expect(preview(page)).toBeVisible();
    const small = await page.evaluate(() =>
      [...document.querySelectorAll('input:not([type=checkbox], [type=radio], [type=range], [type=color], [type=file]), select, textarea')]
        .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16)
        .map((el) => el.outerHTML.slice(0, 80)),
    );
    expect(small, mode).toEqual([]);
  }
});

test('the simple view leaves out the symbol details', async ({ page }) => {
  await openApp(page, '/', 'simple');
  await expect(preview(page).getByText('読み取りを確認しました')).toBeVisible({ timeout: 20_000 });
  await expect(preview(page).getByText(/マスク/)).toHaveCount(0);
  await switchMode(page, 'バーコード');
  await expect(preview(page).getByRole('img').first()).toBeVisible();
  await expect(preview(page).getByText(/モジュール/)).toHaveCount(0);
  await page.getByRole('group', { name: '表示' }).getByRole('button', { name: 'くわしく' }).click();
  await expect(preview(page).getByText(/幅 .* モジュール/)).toBeVisible();
});
