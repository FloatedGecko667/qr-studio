import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openApp, openTab } from './helpers.ts';

const card = (page: Page) => page.getByRole('region', { name: 'NFC・RFID タグ' });
const rows = (page: Page) => page.getByRole('region', { name: '読取履歴' }).getByRole('listitem');

type FakeWindow = Window & { tap: (serial: string, records: { recordType: string; text: string }[]) => void; tapError: () => void; nfcActive: () => boolean };

/** Replaces Web NFC with one the test drives; `fail` is the error name `scan()` rejects with. */
async function fakeNfc(page: Page, fail = '') {
  await page.addInitScript((name) => {
    let active: EventTarget | null = null;
    class NDEFReader extends EventTarget {
      async scan({ signal }: { signal: AbortSignal }) {
        if (name) throw new DOMException('refused', name);
        active = this;
        signal.addEventListener('abort', () => (active = null));
      }
    }
    Object.assign(window, {
      NDEFReader,
      nfcActive: () => active !== null,
      tapError: () => active?.dispatchEvent(new Event('readingerror')),
      tap: (serialNumber: string, records: { recordType: string; text: string }[]) => {
        const message = { records: records.map((r) => ({ recordType: r.recordType, data: new DataView(new TextEncoder().encode(r.text).buffer) })) };
        active?.dispatchEvent(Object.assign(new Event('reading'), { serialNumber, message }));
      },
    });
  }, fail);
}

const tap = (page: Page, serial: string, records: { recordType: string; text: string }[]) =>
  page.evaluate(([s, r]) => (window as unknown as FakeWindow).tap(s, r), [serial, records] as const);
const active = (page: Page) => page.evaluate(() => (window as unknown as FakeWindow).nfcActive());

test('NFC: shows every record and the UID, logs them, and reads until stopped', async ({ page }) => {
  await fakeNfc(page);
  await openApp(page);
  await openTab(page, '読取');
  await card(page).getByRole('button', { name: 'NFCタグを読み取る' }).click();
  await expect(card(page).getByText('タグを待っています', { exact: false })).toBeVisible();

  await tap(page, '04:a2:0b', [
    { recordType: 'url', text: 'https://example.com/tag' },
    { recordType: 'text', text: '棚 A-1' },
  ]);
  await expect(card(page).locator('pre')).toHaveText(['https://example.com/tag', '棚 A-1']);
  await expect(card(page).getByText('04:A2:0B')).toBeVisible();
  await expect(card(page).getByRole('link', { name: '開く' })).toHaveAttribute('href', 'https://example.com/tag');
  await expect(rows(page)).toHaveCount(2);

  // An empty tag is logged by its UID.
  await tap(page, '04:ff:01', []);
  await expect(card(page).getByText('データが書き込まれていません', { exact: false })).toBeVisible();
  await expect(rows(page).first()).toContainText('04:FF:01');

  await page.evaluate(() => (window as unknown as FakeWindow).tapError());
  await expect(card(page).getByText('このタグは読み取れませんでした', { exact: false })).toBeVisible();

  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);

  await card(page).getByRole('button', { name: 'NFCの読み取りを止める' }).click();
  expect(await active(page)).toBe(false);
});

test('NFC: leaving the scan tab stops reading', async ({ page }) => {
  await fakeNfc(page);
  await openApp(page);
  await openTab(page, '読取');
  await card(page).getByRole('button', { name: 'NFCタグを読み取る' }).click();
  await expect.poll(() => active(page)).toBe(true);
  await openTab(page, '生成');
  await expect.poll(() => active(page)).toBe(false);
});

test('NFC: says so when it is turned off', async ({ page }) => {
  await fakeNfc(page, 'NotReadableError');
  await openApp(page);
  await openTab(page, '読取');
  await card(page).getByRole('button', { name: 'NFCタグを読み取る' }).click();
  await expect(card(page).getByText('NFC がオンになっているか', { exact: false })).toBeVisible();
  await expect(card(page).getByRole('button', { name: 'NFCタグを読み取る' })).toBeVisible();
});

test('browsers without Web NFC get an explanation, and RFID readers still work', async ({ page }) => {
  await page.addInitScript(() => Reflect.deleteProperty(window, 'NDEFReader'));
  await openApp(page);
  await openTab(page, '読取');
  await expect(card(page).getByText('Android の Chrome で使えます', { exact: false })).toBeVisible();
  await expect(card(page).getByRole('button', { name: 'NFCタグを読み取る' })).toHaveCount(0);

  // A reader types each tag quickly, followed by Enter. B and D are also mode shortcuts.
  await card(page).getByLabel('RFIDリーダーからの入力').click();
  for (const epc of ['E28011606000020D', '3034257BF7194E4000001A85']) {
    await page.keyboard.type(epc);
    await page.keyboard.press('Enter');
  }
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).first()).toContainText('3034257BF7194E4000001A85');
  await expect(rows(page).first()).toContainText('RFID');
  await expect(card(page).getByLabel('RFIDリーダーからの入力')).toHaveValue('');
  await expect(card(page).getByLabel('RFIDリーダーからの入力')).toBeFocused();
});
