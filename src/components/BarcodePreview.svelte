<script lang="ts">
  import { app } from '../lib/app.svelte';
  import { BARCODE_LABELS, barsWidth } from '../lib/barcode';
  import { codeSurface } from '../lib/ui/codeSurface';
  import { renderBarcodeSvg } from '../lib/barcode/render';
  import { BARCODE_LIMITS, barcodeSize, type BarcodeOutput } from '../lib/barcode/settings';
  import type { BarcodeState } from '../lib/barcode/state.svelte';
  import { exportSized, extensionFor } from '../lib/compose';
  import { canShareFiles, copyImage, copyText, downloadBlob, sanitizeFilename } from '../lib/export/download';
  import { createSharer } from '../lib/export/sharer';
  import { addHistory, newId } from '../lib/storage/records';
  import { formatNumber, t } from '../lib/i18n/index.svelte';
  import { fontDataUrl } from '../lib/render/font';
  import { MAX_CANVAS_PIXELS, canvasToBlob, svgToCanvas } from '../lib/render/raster';
  import { Flash } from '../lib/ui/flash.svelte';
  import BarcodeOutputOptions from './BarcodeOutputOptions.svelte';
  import VerifyPanel, { type VerifyState } from './VerifyPanel.svelte';

  let { code }: { code: BarcodeState } = $props();

  const style = $derived(code.settings.style);
  const type = $derived(code.settings.type);
  const res = $derived(code.result);
  const svg = $derived(res.ok ? renderBarcodeSvg(res.symbol, style) : null);
  const kind = $derived(res.ok ? res.symbol.kind : 'linear');
  const simple = $derived(app.settings.view === 'simple');
  /** Simple view saves a PNG at least this wide, large enough to print. */
  const SIMPLE_MIN_PX = 1000;
  const out: BarcodeOutput = $derived.by(() => {
    const o = code.settings.output;
    if (!simple) return o;
    const px = Math.ceil(SIMPLE_MIN_PX / (svg?.widthUnits ?? 1));
    const limit = kind === 'matrix' ? BARCODE_LIMITS.matrixModulePx[1] : BARCODE_LIMITS.modulePx[1];
    const field = kind === 'matrix' ? 'matrixModulePx' : 'modulePx';
    return { ...o, unit: 'px', format: 'png', [field]: Math.min(limit, Math.max(o[field], px)) };
  });
  /** Printing in pixels means 96 dpi; the simple view prints at the mm size instead. */
  const printOut = $derived(simple ? { ...code.settings.output, unit: 'mm' as const } : out);
  const size = $derived(svg ? barcodeSize(svg, out, kind) : null);
  const tooLarge = $derived(!!size && out.format !== 'svg' && size.pxWidth * size.pxHeight > MAX_CANVAS_PIXELS);
  const readable = $derived(res.ok && res.symbol.expected.length > 0);

  const flash = new Flash();
  let verify: VerifyState = $state({ state: 'idle' });
  const verifyKey = $derived(svg?.svg ?? '');

  /** Output SVG with the font embedded so it renders the same everywhere. */
  async function exportSvg() {
    if (!res.ok) return null;
    const font = style.showText && style.font === 'jetbrains' ? await fontDataUrl() : null;
    return renderBarcodeSvg(res.symbol, style, font);
  }

  async function run(action: () => Promise<void>) {
    try {
      await action();
    } catch (e) {
      flash.show(e instanceof RangeError ? t('output.tooLarge') : t('verify.error'), 'error');
    }
  }

  const baseName = () => sanitizeFilename(`${type}-${code.value}`, 'barcode');

  const download = () =>
    run(async () => {
      const r = await exportSvg();
      if (!r) return;
      const s = barcodeSize(r, out, kind);
      const blob = await exportSized(r.svg, s, out.format, out.unit === 'mm' ? out.dpi : undefined, out.quality, style.bg);
      downloadBlob(blob, `${baseName()}.${extensionFor(out)}`);
    });

  /** Prints at the output size; pixel sizes print at 96 dpi. */
  const print = () =>
    run(async () => {
      const r = await exportSvg();
      if (!r) return;
      const { printSvgs } = await import('../lib/export/print');
      await printSvgs([{ svg: r.svg, svgAttr: barcodeSize(r, printOut, kind).svgAttr }]);
    });

  const shareable = canShareFiles();
  const shareKey = $derived(`${verifyKey}|${JSON.stringify(out)}`);

  async function outputFile(format: BarcodeOutput['format']): Promise<File[]> {
    const r = await exportSvg();
    if (!r) return [];
    const o = { ...out, format };
    const blob = await exportSized(r.svg, barcodeSize(r, o, kind), format, o.unit === 'mm' ? o.dpi : undefined, o.quality, style.bg);
    return [new File([blob], `${baseName()}.${extensionFor(o)}`, { type: blob.type })];
  }

  const shareOutput = createSharer<BarcodeOutput['format']>(outputFile);

  const share = () =>
    run(async () => {
      const outcome = await shareOutput(shareKey, out.format);
      if (outcome === 'retry') flash.show(t('output.shareRetry'), 'warn');
      else if (outcome === 'unsupported') flash.show(t('output.shareFailed'), 'error');
    });

  const copy = () =>
    run(async () => {
      const r = await exportSvg();
      if (!r) return;
      const s = barcodeSize(r, out, kind);
      try {
        await copyImage(await canvasToBlob(await svgToCanvas(r.svg, s.pxWidth, s.pxHeight), 'png'));
        flash.show(t('output.copied'));
      } catch {
        flash.show(t('output.copyFailed'), 'error');
      }
    });

  const copyData = () =>
    run(async () => {
      if (!res.ok) return;
      try {
        await copyText(res.symbol.expected[0] ?? res.symbol.hrt);
        flash.show(t('output.copied'));
      } catch {
        flash.show(t('output.copyFailed'), 'error');
      }
    });

  const saveHistory = () =>
    run(async () => {
      if (!res.ok) return;
      await addHistory({
        id: newId(),
        createdAt: Date.now(),
        kind: kind === 'matrix' ? 'datamatrix' : 'barcode',
        fields: { type, value: code.value, label: BARCODE_LABELS[type] },
        symbol: { ...code.settings.options },
        style: { ...style },
        logoDataUrl: null,
        summary: code.value.slice(0, 120),
      });
      flash.show(t('output.saved'));
    });

  const runVerify = () =>
    run(async () => {
      if (!res.ok) return;
      const key = verifyKey;
      const expected = res.symbol.expected;
      verify = { state: 'running', key };
      try {
        const { verifyImage, readSymbols, canvasImageData, BARCODE_FORMATS } = await import('../lib/verify');
        const r = await exportSvg();
        if (!r) throw new Error('invalid');
        const scale = Math.max(2, Math.ceil(800 / r.widthUnits));
        const canvas = await svgToCanvas(r.svg, Math.round(r.widthUnits * scale), Math.round(r.heightUnits * scale), '#ffffff');
        if (res.symbol.kind === 'stacked') {
          // Every row must read back (書籍JAN: both EAN-13 symbols).
          const read = await readSymbols(canvasImageData(canvas), res.symbol.rows.length + 1, true, BARCODE_FORMATS);
          const texts = read.map((x) => x.text);
          verify = !read.length
            ? { state: 'fail', key }
            : { state: expected.every((e) => texts.includes(e)) ? 'ok' : 'mismatch', format: read[0].format, key };
          return;
        }
        const v = await verifyImage(canvasImageData(canvas), BARCODE_FORMATS);
        verify = !v ? { state: 'fail', key } : { state: expected.includes(v.text) ? 'ok' : 'mismatch', format: v.format, key };
      } catch {
        verify = { state: 'error', key };
      }
    });
</script>

<section class="card stack preview" aria-labelledby="barcode-preview-heading">
  <h2 id="barcode-preview-heading">{t('section.preview')}</h2>

  <div class="canvas" aria-live="polite">
    {#if svg}
      <!-- SVG is generated by renderBarcodeSvg: all text is XML-escaped and colours are validated. -->
      <div class={['symbol code-surface', { matrix: kind === 'matrix', tall: kind === 'stacked' }]} {@attach codeSurface} role="img" aria-label={`${BARCODE_LABELS[type]}: ${res.ok ? res.symbol.hrt : ''}`}>{@html svg.svg}</div>
    {:else}
      <div class="placeholder" aria-hidden="true">|||||</div>
    {/if}
  </div>

  {#if res.ok && !simple}
    <p class="status">
      {#if res.symbol.kind === 'matrix'}
        {t('barcode.statusMatrix', {
          type: BARCODE_LABELS[type],
          size: res.symbol.sizeLabel.replace('x', ' × '),
          used: res.symbol.usedCodewords,
          total: res.symbol.dataCodewords,
          count: res.symbol.dataLength,
        })}
      {:else}
        {t('barcode.status', { type: BARCODE_LABELS[type], modules: formatNumber(Math.round(barsWidth(res.symbol) * 10) / 10), count: res.symbol.dataLength })}
        {#if res.symbol.kind === 'fourstate'}<br />{t('barcode.postalData', { data: res.symbol.hrt })}{/if}
      {/if}
    </p>
  {/if}

  <div class="stack output">
    {#if simple}
      {#if size}<p class="muted">{t('output.simpleNote', { w: formatNumber(size.pxWidth), h: formatNumber(size.pxHeight) })}</p>{/if}
    {:else}
      <BarcodeOutputOptions {code} {out} {kind} {svg} {size} {tooLarge} />
    {/if}

    <div class={['row', { big: simple }]}>
      <button type="button" class="btn primary" disabled={!svg || tooLarge} onclick={download} data-shortcut="save">{t(simple ? 'output.downloadPng' : 'output.download')}</button>
      <button type="button" class="btn" disabled={!svg} onclick={print} data-shortcut="print">{t('output.print')}</button>
      <button type="button" class="btn" disabled={!svg || tooLarge} onclick={copy} data-shortcut="copy">{t('output.copy')}</button>
      {#if shareable}<button type="button" class="btn" disabled={!svg || tooLarge} onclick={share}>{t('output.share')}</button>{/if}
      {#if !simple}
        <button type="button" class="btn" disabled={!svg} onclick={copyData}>{t('output.copyText')}</button>
        <button type="button" class="btn" disabled={!svg} onclick={saveHistory}>{t('output.saveHistory')}</button>
      {/if}
    </div>
    {#if flash.message}<p class="msg {flash.kind}" role="status">{flash.message}</p>{/if}
  </div>

  {#if !simple}
    <VerifyPanel
      {verify}
      currentKey={verifyKey}
      disabled={!svg || !readable}
      failText={t('barcode.verify.fail')}
      unsupportedText={svg && !readable ? t('barcode.verify.unsupported') : undefined}
      onRun={runVerify} />
  {/if}
</section>

<style>
  p {
    margin: 0;
  }
  /* Simple view: large, easy targets for the main actions. */
  .row.big :global(.btn) {
    min-height: 48px;
    padding-inline: 18px;
    font-size: 15px;
  }
  .canvas {
    display: grid;
    place-items: center;
    background: repeating-conic-gradient(var(--surface-2) 0% 25%, var(--surface) 0% 50%) 50% / 16px 16px;
    border-radius: 8px;
    padding: 16px;
    min-height: 180px;
  }
  .symbol {
    width: 100%;
    max-width: 480px;
    line-height: 0;
  }
  .symbol.matrix {
    max-width: 280px;
  }
  /* Stacked symbols (書籍JAN) are taller than wide: size them by width and keep the ratio. */
  .symbol.tall {
    max-width: 220px;
  }
  .symbol.tall :global(svg) {
    max-height: none;
  }
  .symbol :global(svg) {
    width: 100%;
    height: auto;
    max-height: 360px;
  }
  /* Two-column layout: shrink the symbol on short screens so the whole card stays in view. */
  @media (min-width: 861px) {
    .symbol.matrix {
      max-width: min(280px, max(140px, calc(100dvh - var(--ribbon-h, 0px) - 560px)));
    }
    .symbol :global(svg) {
      max-height: min(360px, max(120px, calc(100dvh - var(--ribbon-h, 0px) - 560px)));
    }
    .symbol.tall {
      max-width: min(220px, max(120px, calc((100dvh - var(--ribbon-h, 0px) - 560px) * 0.68)));
    }
    .symbol.tall :global(svg) {
      max-height: none;
    }
  }
  .placeholder {
    font-size: 48px;
    font-weight: 700;
    letter-spacing: 2px;
    color: var(--border);
  }
  .status {
    font-size: 13px;
    color: var(--text-2);
    word-break: break-word;
  }
  .output {
    border-top: 1px solid var(--border);
    padding-top: 12px;
  }
</style>
