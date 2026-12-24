import { expect, type Page } from '@playwright/test';

/**
 * Opens the app with a clean slate (settings, history and scan progress live in storage).
 * New users start in the simple view; tests use the detailed one unless they ask for `simple`.
 * Phones fold the settings cards; tests open them all unless they pass `openCards`.
 */
const ALL_CARDS = ['symbol', 'style', 'barcode-style', 'capacity', 'capacity2d', 'print-width', 'distance'];
export async function openApp(page: Page, path = '/', view: 'simple' | 'detailed' = 'detailed', openCards = ALL_CARDS): Promise<void> {
  await page.addInitScript((settings) => {
    try {
      if (!localStorage.getItem('qr-studio:settings')) localStorage.setItem('qr-studio:settings', JSON.stringify(settings));
    } catch {
      // Storage blocked: the app falls back to its defaults.
    }
  }, { view, openCards });
  await page.goto(path);
  await expect(page.getByRole('heading', { name: 'プレビュー' })).toBeVisible();
}

export async function switchMode(page: Page, mode: 'QRコード' | 'バーコード' | '2次元コード'): Promise<void> {
  await page.getByRole('group', { name: 'コードの種類' }).getByRole('button', { name: mode }).click();
}

export async function openTab(page: Page, name: '生成' | '一括生成' | '読取' | '履歴'): Promise<void> {
  await page.getByRole('navigation').getByRole('button', { name, exact: true }).click();
}

export const preview = (page: Page) => page.getByRole('region', { name: 'プレビュー' });

/** Picks a content kind; the less common ones are behind "More". */
export async function selectKind(page: Page, name: string): Promise<void> {
  const group = page.getByRole('group', { name: '内容' });
  const button = group.getByRole('button', { name, exact: true });
  if (!(await button.isVisible())) await group.getByRole('button', { name: 'その他' }).click();
  await button.click();
}
