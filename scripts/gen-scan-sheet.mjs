// Builds a printable A4 test sheet for scanning with real phones, using the app's own encoders.
// Usage: npm run scan-sheet  →  scan-test/sheet.pdf
// Every code is screenshotted from the finished page and decoded with zxing before the PDF is written.
import { mkdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';

const require = createRequire(import.meta.url);
const wasmBinary = await readFile(require.resolve('zxing-wasm/reader/zxing_reader.wasm'));
prepareZXingModule({ overrides: { wasmBinary } });

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
const load = (path) => vite.ssrLoadModule(path);
const [{ DEFAULT_STYLE, DEFAULT_SYMBOL }, { DEFAULT_OPTIMIZE, buildOptimized, decompressText }, { FORMS }] = await Promise.all(
  ['/src/lib/settings.ts', '/src/lib/optimize.ts', '/src/lib/payload/forms.ts'].map(load),
);
const [{ runPipeline }, { renderSvg }, { DESIGN_TEMPLATES }] = await Promise.all(
  ['/src/lib/pipeline.ts', '/src/lib/render/svg.ts', '/src/lib/render/designs.ts'].map(load),
);
const [barcode, { renderBarcodeSvg }, { DEFAULT_BARCODE_STYLE }] = await Promise.all(
  ['/src/lib/barcode/index.ts', '/src/lib/barcode/render.ts', '/src/lib/barcode/settings.ts'].map(load),
);

/** Cards of the sheet. `widthMm` is the printed width including the quiet zone. */
const cards = [];

function qr(title, kind, fields, { symbol = {}, style = {}, optimize = {}, moduleMm = 0.6, note = '' } = {}) {
  const payload = buildOptimized(kind, { ...FORMS[kind].defaults, ...fields }, { ...DEFAULT_OPTIMIZE, ...optimize });
  const out = runPipeline(payload, { ...DEFAULT_SYMBOL, ...symbol });
  if (out.status !== 'ok') throw new Error(`${title}: ${out.status} ${JSON.stringify(out.errors ?? out.feature ?? '')}`);
  const merged = { ...DEFAULT_STYLE, ...style };
  const render = {
    ...merged,
    overlayRatio: merged.overlay === 'none' ? 0 : merged.overlayRatio,
    logoDataUrl: null,
    centerText: merged.overlay === 'text' ? merged.centerText : '',
    fontFamily: 'sans-serif',
    fontDataUrl: null,
  };
  const svgs = out.result.symbols.map((s) => renderSvg(s, render));
  const parts = svgs.map((r) => ({ svg: r.svg, widthMm: r.widthUnits * moduleMm, heightMm: r.heightUnits * moduleMm }));
  cards.push({ title, note, expected: payload.text, compressed: Boolean(payload.compressed) && Boolean(out.compression), parts });
}

function bar(title, type, value, { moduleMm = 0.33, style = {}, note = '' } = {}) {
  const out = barcode.encodeBarcode(type, value, barcode.DEFAULT_BARCODE_OPTIONS);
  if (!out.ok) throw new Error(`${title}: ${out.error}`);
  const matrix = barcode.IS_MATRIX.has(type);
  const r = renderBarcodeSvg(out.symbol, { ...DEFAULT_BARCODE_STYLE, font: 'sans', showText: !matrix, ...style });
  // The bar SVG stretches to any box, so both sides must come from the same module size.
  const parts = [{ svg: r.svg, widthMm: r.widthUnits * moduleMm, heightMm: r.heightUnits * moduleMm }];
  cards.push({ title, note, expected: value, accepted: out.symbol.expected, parts });
}

const template = (id) => ({ ...DESIGN_TEMPLATES.find((d) => d.id === id).style });
const URL = 'https://example.com/scan-test';

qr('URL', 'url', { url: URL });
qr('日本語テキスト（UTF-8）', 'text', { text: '読取テスト：日本語の表示確認。ゔ・髙・﨑' });
qr('日本語テキスト（Shift_JIS）', 'text', { text: '読取テスト：漢字モードの確認' }, { symbol: { charset: 'sjis' } });
qr('Wi-Fi（記号を含む）', 'wifi', { ssid: 'Test;Net:5G', password: 'p@ss;word,"1"' }, { note: '接続はせず、ネットワーク名とパスワードの表示を確認' });
qr('連絡先 vCard', 'vcard', { lastName: '山田', firstName: '太郎', org: 'テスト株式会社', tel: '03-0000-0000', email: 'taro@example.com' });
qr('連絡先 MeCard', 'mecard', { lastName: '山田', firstName: '花子', tel: '03-0000-0000', email: 'hanako@example.com' });
qr('予定（端末の現地時刻）', 'event', { summary: '読取テスト会議', start: '2027-01-15T10:00', end: '2027-01-15T11:00', location: '会議室A' }, { note: '10:00 開始と表示されるか。保存は不要' });
qr('予定（日本時間）', 'event', { summary: '読取テスト会議（JST）', start: '2027-01-15T10:00', end: '2027-01-15T11:00', timeZone: 'Asia/Tokyo' }, { note: '日本の端末で 10:00 開始と表示されるか。保存は不要' });
qr('位置情報', 'geo', { lat: '35.6812', lng: '139.7671', label: '東京駅' });
qr('電話', 'tel', { tel: '03-0000-0000' }, { note: '発信はしない' });
qr('SMS', 'sms', { tel: '03-0000-0000', message: '読取テスト' }, { note: '送信はしない' });
qr('メール', 'email', { to: 'test@example.com', subject: '読取テスト', body: '本文です' }, { note: '送信はしない' });
qr('圧縮（アプリ専用）', 'text', { text: 'QR Studio の圧縮テスト。'.repeat(12) }, { optimize: { deflate: true }, note: 'アプリの「読み取る」だけが元の文章に戻せる' });

qr('マイクロQR', 'text', { text: 'MICRO-1234' }, { symbol: { type: 'micro' }, moduleMm: 0.8, note: '標準カメラは非対応の場合がある' });
qr('rMQR', 'text', { text: 'RMQR-1234567' }, { symbol: { type: 'rmqr' }, moduleMm: 0.8, note: '標準カメラは非対応の場合がある' });
qr('連結QR（2個）', 'text', { text: '連結QRの読取テストです。'.repeat(8) }, { symbol: { structuredAppend: 2 }, moduleMm: 0.5, note: '2個とも読むと1つの文章になる（アプリ）' });

qr('小さい印刷（1モジュール0.25mm）', 'url', { url: URL }, { moduleMm: 0.25, note: '読める距離も確認' });
for (const [id, name] of [['dots', 'ドット'], ['ocean', '円形グラデーション'], ['lines', '縦線'], ['gem', 'ひし形'], ['scanMeBlue', '枠とラベル']]) {
  qr(`デザイン：${name}`, 'url', { url: URL }, { style: template(id) });
}
qr('中央の文字（誤り訂正H）', 'url', { url: URL }, { symbol: { ecLevel: 'H' }, style: { overlay: 'text', centerText: 'QR', overlayRatio: 0.25 } });

bar('EAN-13 / JAN', 'ean13', '490123456789');
bar('EAN-8', 'ean8', '4901234');
bar('UPC-A', 'upca', '03600029145');
bar('UPC-E', 'upce', '0123456');
bar('Code 128', 'code128', 'QR-Studio 2026');
bar('GS1-128', 'gs1-128', '(01)04912345678904(17)271231(10)ABC123');
bar('Code 39', 'code39', 'CODE-39');
bar('Code 93', 'code93', 'Code93');
bar('ITF', 'itf', '12345678', { moduleMm: 0.4 });
bar('ITF-14', 'itf14', '1490123456789', { moduleMm: 0.4, style: { bearer: 'frame' } });
bar('NW-7', 'codabar', 'A123456A');
bar('Data Matrix', 'datamatrix', 'QR Studio Data Matrix 2026', { moduleMm: 0.8 });
bar('GS1 DataMatrix', 'gs1-datamatrix', '(01)04912345678904(17)271231(10)ABC123', { moduleMm: 0.8 });
bar('PDF417', 'pdf417', 'QR Studio PDF417 2026', { moduleMm: 0.4 });
bar('Aztec', 'aztec', 'QR Studio Aztec 2026', { moduleMm: 0.8 });

await vite.close();

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const cardHtml = (card, i) => `
<section>
  <h2>${i + 1}. ${esc(card.title)}</h2>
  <div class="codes">${card.parts.map((p, j) => `<div class="code" id="c${i}-${j}" style="width:${p.widthMm}mm;height:${p.heightMm}mm">${p.svg}</div>`).join('')}</div>
  <p class="expected">${esc(card.expected.length > 90 ? `${card.expected.slice(0, 90)}…` : card.expected)}</p>
  ${card.note ? `<p class="note">${esc(card.note)}</p>` : ''}
  <p class="check">iPhone：カメラ□ アプリ□　／　Android：カメラ□ アプリ□</p>
</section>`;
const html = `<!doctype html><html lang="ja"><meta charset="utf-8"><title>QR Studio 読取テストシート</title><style>
@page { size: A4; margin: 10mm; }
body { margin: 0; font: 9pt sans-serif; color: #000; background: #fff; }
header { margin-bottom: 4mm; } h1 { font-size: 13pt; margin: 0 0 1mm; } p { margin: 0; }
main { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; }
section { break-inside: avoid; border: 0.2mm solid #999; border-radius: 2mm; padding: 3mm; }
h2 { font-size: 10pt; margin: 0 0 2mm; }
.codes { display: flex; gap: 4mm; justify-content: center; align-items: center; }
.code svg { display: block; width: 100%; height: 100%; }
.expected { font-size: 7pt; white-space: pre-wrap; overflow-wrap: anywhere; margin-top: 2mm; color: #333; }
.note { font-size: 8pt; margin-top: 1mm; } .check { margin-top: 2mm; }
</style><header><h1>QR Studio 読取テストシート</h1>
<p>倍率100%（実際のサイズ）で印刷してください。「カメラ」は端末の標準カメラ、「アプリ」は QR Studio の「読み取る」です。読めたら□に印を付け、読めない・内容が違う場合は番号を控えてください。</p>
<p>内容はすべて架空のテストデータです。接続・発信・送信はしないでください。</p></header>
<main>${cards.map(cardHtml).join('')}</main></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 4 });
await page.setContent(html);

/** True when `result` is what the card encodes. */
const matches = (card, result) => {
  if (card.compressed) return decompressText(result.bytes) === card.expected;
  if (card.accepted) return card.accepted.includes(result.text);
  return result.text === card.expected;
};

const failures = [];
for (const [i, card] of cards.entries()) {
  const results = [];
  for (const j of card.parts.keys()) {
    const png = await page.locator(`#c${i}-${j}`).screenshot();
    const [result] = await readBarcodes(png, { tryHarder: true, maxNumberOfSymbols: 1 });
    if (result?.isValid) results.push(result);
  }
  const whole = card.parts.length > 1 ? { text: results.map((r) => r.text).join('') } : results[0];
  if (results.length !== card.parts.length || !matches(card, whole)) {
    failures.push(`${i + 1}. ${card.title}: ${JSON.stringify(results.map((r) => [r.format, r.text]))}`);
  } else if (card.accepted) {
    // Barcodes add check digits to the input, so print what a reader actually returns.
    await page.locator(`section:nth-of-type(${i + 1}) .expected`).evaluate((el, text) => (el.textContent = text), whole.text);
  }
}

await mkdir('scan-test', { recursive: true });
await page.pdf({ path: 'scan-test/sheet.pdf', preferCSSPageSize: true, printBackground: true });
await page.screenshot({ path: 'scan-test/preview.png', fullPage: true, scale: 'css' });
await browser.close();

process.stdout.write(`${cards.length} cards, ${cards.length - failures.length} decoded\n`);
if (failures.length) {
  process.stdout.write(`${failures.join('\n')}\n`);
  process.exitCode = 1;
}
