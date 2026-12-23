import { expect, test, type Page } from '@playwright/test';
import { openApp } from './helpers.ts';

const draft = (page: Page) => page.evaluate(() => sessionStorage.getItem('qr-studio:update-draft'));
/** What an update does: a new worker takes over and the page reloads itself. */
async function reloadForUpdate(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new Event('controllerchange')));
  await page.reload();
}

test('typed input survives an update reload and leaves nothing in storage', async ({ page }) => {
  await openApp(page);
  await page.getByLabel('URL', { exact: true }).fill('https://example.com/typed');
  await reloadForUpdate(page);
  await expect(page.getByLabel('URL', { exact: true })).toHaveValue('https://example.com/typed');
  expect(await draft(page)).toBeNull();
});

test('batch text survives an update reload', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: '一括生成', exact: true }).click();
  await page.locator('textarea').fill('one\ntwo');
  await reloadForUpdate(page);
  await expect(page.locator('textarea')).toHaveValue('one\ntwo');
  expect(await draft(page)).toBeNull();
});

test('an ordinary reload stores nothing', async ({ page }) => {
  await openApp(page);
  await page.getByLabel('URL', { exact: true }).fill('https://example.com/typed');
  await page.reload();
  await expect(page.getByLabel('URL', { exact: true })).toHaveValue('https://example.com');
  expect(await draft(page)).toBeNull();
});

test('a hand-picked CSV column and a barcode value survive an update reload', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: '一括生成', exact: true }).click();
  await page.locator('textarea').fill('a,b\nhttps://a.example,https://b.example');
  await page.locator('input[type=radio][value=csv], button:has-text("CSV")').first().click();
  const kindSelect = page.locator('select').filter({ has: page.locator('option[value=url]') });
  await kindSelect.selectOption('url');
  const column = page.locator('select').filter({ has: page.locator('option', { hasText: /^b$/ }) }).first();
  await column.selectOption({ label: 'b' });
  const picked = await column.inputValue();
  await reloadForUpdate(page);
  await expect(column).toHaveValue(picked);

  await page.goto('/?mode=barcode&tab=generate');
  const value = page.locator('.inputs input[type=text], .inputs textarea').first();
  await value.fill('KEEP-123');
  await reloadForUpdate(page);
  await expect(value).toHaveValue('KEEP-123');
  expect(await draft(page)).toBeNull();
});
