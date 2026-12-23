import { expect, test, type Locator, type Page } from '@playwright/test';
import { openApp, preview, switchMode } from './helpers.ts';

// Runs only in the "force-dark" project: Chromium with Auto Dark Mode for Web Contents.
// With the "system" theme the browser reports a dark preference and the app's own dark theme
// applies, so nothing is force-darkened. Force-dark only kicks in when the light theme is chosen.
//
// codeSurface paints codes to a canvas because force-dark in older Chromium lightens the dark
// shapes of a small inline SVG (even inside `color-scheme: only light`) but leaves canvas pixels
// alone. Chromium 161 no longer does, so these tests cannot show the difference any more.

async function openLight(page: Page): Promise<void> {
  await openApp(page);
  await page.locator('summary[aria-label="表示設定"]').click();
  await page.getByLabel('テーマ').selectOption('light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
}

/** Share of dark and light pixels in an element's screenshot. */
async function tones(page: Page, target: Locator): Promise<{ dark: number; light: number }> {
  const png = (await target.screenshot()).toString('base64');
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let dark = 0;
    let light = 0;
    for (let i = 0; i < d.length; i += 4) {
      const y = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      if (y < 64) dark++;
      else if (y > 192) light++;
    }
    const n = d.length / 4;
    return { dark: dark / n, light: light / n };
  }, png);
}

test('QR keeps its colours while the page is darkened', async ({ page }) => {
  await openLight(page);
  const symbol = preview(page).locator('.symbol');
  await expect(symbol.locator('canvas')).toBeVisible();

  // The page itself is re-coloured by the browser.
  const bg = await tones(page, page.locator('header').first());
  expect(bg.dark).toBeGreaterThan(0.5);

  const qr = await tones(page, symbol);
  expect(qr.dark).toBeGreaterThan(0.2);
  expect(qr.light).toBeGreaterThan(0.2);

  // Still painted after the content (and so the SVG) changes.
  await page.getByLabel('URL', { exact: true }).fill('https://example.com/changed-content');
  await expect(symbol.locator('canvas')).toBeVisible();
  const changed = await tones(page, symbol);
  expect(changed.dark).toBeGreaterThan(0.2);
});

test('barcodes keep their colours too', async ({ page }) => {
  await openLight(page);
  await switchMode(page, 'バーコード');
  const symbol = preview(page).locator('.symbol');
  await expect(symbol.locator('canvas')).toBeVisible();
  const bars = await tones(page, symbol);
  expect(bars.dark).toBeGreaterThan(0.2);
  expect(bars.light).toBeGreaterThan(0.2);
  // Another type replaces the SVG; the painted copy follows.
  await page.getByRole('combobox', { name: 'バーコードの種類' }).selectOption({ label: '書籍JAN / Book JAN' });
  await expect(symbol.locator('canvas')).toBeVisible();
  expect((await tones(page, symbol)).dark).toBeGreaterThan(0.1);
});

test('the preview dock thumbnail keeps its colours on phones', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 860 });
  await openLight(page);
  await page.mouse.wheel(0, 1600);
  const thumb = page.getByRole('button', { name: 'プレビューを表示' }).locator('.thumb');
  await expect(thumb.locator('canvas')).toBeVisible();
  const t = await tones(page, thumb);
  // Scaling to 56px turns module edges grey (dark share 0.17 on macOS); a lightened symbol has almost none.
  expect(t.dark).toBeGreaterThan(0.12);
  expect(t.light).toBeGreaterThan(0.2);
});
