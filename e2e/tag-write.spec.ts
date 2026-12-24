import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openApp, preview } from './helpers.ts';

const dialog = (page: Page) => page.getByRole('dialog', { name: 'タグに書き込む' });

interface Written {
  recordType: string;
  data: string;
  overwrite: boolean;
}
type FakeWindow = Window & { tapTag: (held: string, fail?: string) => void; written: Written[]; nfcActive: () => boolean };

/** Replaces Web NFC with one the test drives; `scanFail` is the error name `scan()` rejects with. */
async function fakeNfc(page: Page, scanFail = '') {
  await page.addInitScript((failure) => {
    type Pending = { record: { recordType: string; data: string }; overwrite: boolean; resolve: () => void; reject: (e: unknown) => void };
    let active: EventTarget | null = null;
    let pending: Pending | null = null;
    const written: unknown[] = [];
    class NDEFReader extends EventTarget {
      async scan({ signal }: { signal: AbortSignal }) {
        if (failure) throw new DOMException('refused', failure);
        active = this;
        signal.addEventListener('abort', () => (active = null));
      }
      write(message: { records: { recordType: string; data: string }[] }, { overwrite, signal }: { overwrite: boolean; signal: AbortSignal }) {
        return new Promise<void>((resolve, reject) => {
          pending = { record: message.records[0], overwrite, resolve, reject };
          signal.addEventListener('abort', () => {
            pending = null;
            reject(new DOMException('aborted', 'AbortError'));
          });
        });
      }
    }
    Object.assign(window, {
      NDEFReader,
      written,
      nfcActive: () => active !== null,
      // A tag holding the text `held` ('' for a blank tag) touches the phone.
      tapTag: (held: string, fail = '') => {
        const records = held ? [{ recordType: 'text', data: new DataView(new TextEncoder().encode(held).buffer) }] : [];
        active?.dispatchEvent(Object.assign(new Event('reading'), { serialNumber: '04:a2', message: { records } }));
        const p = pending;
        pending = null;
        if (!p) return;
        if (fail) p.reject(new DOMException('', fail));
        else if (held && !p.overwrite) p.reject(new DOMException('', 'NotAllowedError'));
        else {
          written.push({ recordType: p.record.recordType, data: p.record.data, overwrite: p.overwrite });
          p.resolve();
        }
      },
    });
  }, scanFail);
}

const tap = (page: Page, held: string, fail?: string) =>
  page.evaluate(([h, f]) => (window as unknown as FakeWindow).tapTag(h!, f), [held, fail] as const);
const written = (page: Page) => page.evaluate(() => (window as unknown as FakeWindow).written);
const active = (page: Page) => page.evaluate(() => (window as unknown as FakeWindow).nfcActive());

async function openWriter(page: Page, url = 'https://example.com/tag') {
  if (url) await page.getByRole('textbox', { name: 'URL', exact: true }).fill(url);
  await preview(page).getByRole('button', { name: 'タグに書き込む' }).click();
  await expect(dialog(page)).toBeVisible();
}

const start = (page: Page) => dialog(page).getByRole('button', { name: 'NFCタグに書き込む' }).click();

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
}

test('NFC: writes a blank tag, and asks before overwriting one that holds data', async ({ page }) => {
  await fakeNfc(page);
  await openApp(page);
  await openWriter(page);
  await expect(dialog(page).getByText('NTAG213', { exact: false })).toBeVisible();
  await start(page);
  await expect(dialog(page).getByText('タグを待っています', { exact: false })).toBeVisible();
  await tap(page, '');
  await expect(dialog(page).getByText('書き込みました', { exact: true })).toBeVisible();
  expect(await written(page)).toEqual([{ recordType: 'url', data: 'https://example.com/tag', overwrite: false }]);

  await dialog(page).getByRole('button', { name: '別のタグに書き込む' }).click();
  await tap(page, '大事なメモ');
  await expect(dialog(page).getByText('すでにデータがあります', { exact: false })).toBeVisible();
  await expect(dialog(page).getByText('大事なメモ')).toBeVisible();
  expect(await written(page)).toHaveLength(1);
  await expectAccessible(page);

  await dialog(page).getByRole('button', { name: '上書きする' }).click();
  await expect(dialog(page).getByText('次に近づけたタグを上書きします', { exact: false })).toBeVisible();
  await tap(page, '大事なメモ');
  await expect(dialog(page).getByText('書き込みました', { exact: true })).toBeVisible();
  expect((await written(page))[1].overwrite).toBe(true);

  // The next tag is protected again, and closing the dialog releases NFC.
  await dialog(page).getByRole('button', { name: '別のタグに書き込む' }).click();
  await tap(page, '別のメモ');
  await expect(dialog(page).getByText('別のメモ')).toBeVisible();
  expect(await written(page)).toHaveLength(2);
  await dialog(page).getByRole('button', { name: '閉じる' }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect(await active(page)).toBe(false);
});

test('NFC: explains failures, and stopping cancels the write', async ({ page }) => {
  await fakeNfc(page);
  await openApp(page);
  await openWriter(page);
  await start(page);
  await tap(page, '', 'NetworkError');
  await expect(dialog(page).getByText('書き込めませんでした', { exact: false })).toBeVisible();
  await start(page);
  await tap(page, '', 'NotSupportedError');
  await expect(dialog(page).getByText('このタグには書き込めません', { exact: false })).toBeVisible();

  await start(page);
  await dialog(page).getByRole('button', { name: '書き込みをやめる' }).click();
  expect(await active(page)).toBe(false);
  await tap(page, '');
  expect(await written(page)).toEqual([]);
  // Writing works again after stopping.
  await start(page);
  await expect.poll(() => active(page)).toBe(true);
  await tap(page, '');
  await expect(dialog(page).getByText('書き込みました', { exact: true })).toBeVisible();
});

test('NFC: says so when it is turned off', async ({ page }) => {
  await fakeNfc(page, 'NotReadableError');
  await openApp(page);
  await openWriter(page);
  await start(page);
  await expect(dialog(page).getByText('NFC がオンになっているか', { exact: false })).toBeVisible();
  await expect(dialog(page).getByRole('button', { name: 'NFCタグに書き込む' })).toBeEnabled();
});

test('NFC: needs content, and warns when common tags are too small', async ({ page }) => {
  await fakeNfc(page);
  await openApp(page);
  await page.getByRole('textbox', { name: 'URL', exact: true }).fill('');
  await openWriter(page, '');
  await expect(dialog(page).getByText('先に生成画面で内容を入力してください')).toBeVisible();
  await expect(dialog(page).getByRole('button', { name: 'NFCタグに書き込む' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await openWriter(page, `https://example.com/${'a'.repeat(900)}`);
  await expect(dialog(page).getByText('一般的な NFC タグ（最大 872 バイト）には入りません', { exact: false })).toBeVisible();
});

test('RFID: checks the numbers, but writing is marked as in preparation', async ({ page }) => {
  await page.addInitScript(() => Reflect.deleteProperty(window, 'NDEFReader'));
  await openApp(page);
  await openWriter(page);
  await expect(dialog(page).getByText('この端末・ブラウザでは NFC タグに書き込めません', { exact: false })).toBeVisible();
  await dialog(page).getByRole('button', { name: 'RFID (UHF)' }).click();
  await expect(dialog(page).getByText('準備中', { exact: false })).toBeVisible();
  const epc = dialog(page).getByLabel('新しい EPC');
  await epc.fill('3034257BF7194E4000001A85');
  await expect(dialog(page).getByText('96 ビット')).toBeVisible();
  await epc.fill('30G4');
  await expect(dialog(page).getByText('16進数（0〜9、A〜F）で入力してください')).toBeVisible();
  await epc.fill('30342');
  await expect(dialog(page).getByText('4桁単位で', { exact: false })).toBeVisible();
  await expect(dialog(page).getByRole('button', { name: 'リーダーに接続' })).toBeDisabled();
  await expect(dialog(page).getByRole('button', { name: 'RFIDタグに書き込む' })).toBeDisabled();
  await expectAccessible(page);
});

test('the simple view offers tag writing only where NFC works', async ({ page, context }) => {
  await page.addInitScript(() => Reflect.deleteProperty(window, 'NDEFReader'));
  await openApp(page, '/', 'simple');
  await expect(preview(page).getByRole('button', { name: 'タグに書き込む' })).toHaveCount(0);
  const nfcPage = await context.newPage();
  await fakeNfc(nfcPage);
  await openApp(nfcPage, '/', 'simple');
  await expect(preview(nfcPage).getByRole('button', { name: 'タグに書き込む' })).toBeVisible();
});
