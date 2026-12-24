<script lang="ts">
  import { codeSurface } from '../lib/ui/codeSurface';
  import { app } from '../lib/app.svelte';
  import { exportBlob, exportPdf, extensionFor, renderStyle, symbolSvgs } from '../lib/compose';
  import { canShareFiles, copyImage, copyText, downloadBlob, zipFiles } from '../lib/export/download';
  import { createSharer } from '../lib/export/sharer';
  import { formatNumber, t } from '../lib/i18n/index.svelte';
  import { fontDataUrl } from '../lib/render/font';
  import { composeSheet, outputSize } from '../lib/render/output';
  import { MAX_CANVAS_PIXELS, canvasToBlob, svgToCanvas } from '../lib/render/raster';
  import { renderSvg, type SvgResult } from '../lib/render/svg';
  import { LIMITS, type OutputSettings } from '../lib/settings';
  import { addHistory, newId } from '../lib/storage/records';
  import { versionLabel } from '../lib/encoder';
  import type { Suggestion } from '../lib/pipeline';
  import { qrFileName } from '../lib/filename';
  import { nfcSupported } from '../lib/nfc';
  import { matchesPayload } from '../lib/qrVerify';
  import { Flash } from '../lib/ui/flash.svelte';
  import { lazy } from '../lib/ui/lazy';
  import QrAutoVerify from './QrAutoVerify.svelte';
  import QrOutputOptions from './QrOutputOptions.svelte';
  import VerifyPanel, { type VerifyState } from './VerifyPanel.svelte';

  const style = $derived(app.settings.style);
  const pipe = $derived(app.pipeline);
  const svgs: SvgResult[] = $derived(
    pipe.status === 'ok' ? symbolSvgs(pipe.result.symbols, renderStyle(style, app.logoDataUrl, null)) : [],
  );
  const simple = $derived(app.settings.view === 'simple');
  /** Simple view saves a PNG at least this wide, large enough to print. */
  const SIMPLE_MIN_PX = 1000;
  const out: OutputSettings = $derived.by(() => {
    const o = app.settings.output;
    if (!simple) return o;
    const w = svgs[0]?.widthUnits ?? 1;
    return { ...o, unit: 'px', format: 'png', modulePx: Math.min(LIMITS.modulePx[1], Math.max(o.modulePx, Math.ceil(SIMPLE_MIN_PX / w))) };
  });
  /** Printing in pixels means 96 dpi; the simple view prints at the mm size instead. */
  const printOut = $derived(simple ? { ...app.settings.output, unit: 'mm' as const } : out);
  const size = $derived(svgs.length ? outputSize(svgs[0], out) : null);
  const tooLarge = $derived(!!size && out.format !== 'svg' && size.pxWidth * size.pxHeight > MAX_CANVAS_PIXELS);

  const flash = new Flash();
  let verify: VerifyState = $state({ state: 'idle' });
  const verifyKey = $derived(svgs.map((s) => s.svg).join('|'));

  function confirmDangerous(): boolean {
    return !app.payload.warnings.includes('payload.url.dangerous') || confirm(t('payload.dangerousConfirm'));
  }

  const needsFont = $derived(style.label.trim() !== '' || (style.overlay === 'text' && style.centerText !== ''));

  /** Re-renders with the font embedded when the output cannot use document fonts. */
  async function exportSvgs(forRaster: boolean): Promise<SvgResult[]> {
    if (pipe.status !== 'ok') return [];
    const embed = needsFont && (forRaster || style.embedFont);
    const font = embed ? await fontDataUrl() : null;
    return pipe.result.symbols.map((s) => renderSvg(s, renderStyle(style, app.logoDataUrl, font)));
  }

  function baseName(): string {
    const fallback = pipe.status === 'ok' ? `qr-${pipe.result.symbols[0].spec.label}` : 'qr';
    return qrFileName(app.kind, app.fields[app.kind], app.payload.text, fallback);
  }

  async function run(action: () => Promise<void>) {
    try {
      await action();
    } catch (e) {
      flash.show(e instanceof RangeError ? t('output.tooLarge') : t('verify.error'), 'error');
    }
  }

  const download = () =>
    run(async () => {
      if (!confirmDangerous()) return;
      const [first] = await exportSvgs(out.format !== 'svg');
      if (!first) return;
      downloadBlob(await exportBlob(first, out, style.bg), `${baseName()}.${extensionFor(out)}`);
    });

  /** Prints every symbol (one per page) at the output size; pixel sizes print at 96 dpi. */
  const print = () =>
    run(async () => {
      if (!confirmDangerous()) return;
      const list = await exportSvgs(true);
      const { printSvgs } = await import('../lib/export/print');
      await printSvgs(list.map((r) => ({ svg: r.svg, svgAttr: outputSize(r, printOut).svgAttr })));
    });

  const downloadAll = () =>
    run(async () => {
      if (!confirmDangerous()) return;
      const list = await exportSvgs(out.format !== 'svg');
      // PDF: one file, one symbol per page, instead of a ZIP of single-page PDFs.
      if (out.format === 'pdf') {
        downloadBlob(await exportPdf(list, out), `${baseName()}-x${list.length}.pdf`);
        return;
      }
      const files = [];
      for (const [i, r] of list.entries()) {
        files.push({ name: `${baseName()}-${i + 1}of${list.length}.${extensionFor(out)}`, blob: await exportBlob(r, out, style.bg) });
      }
      downloadBlob(await zipFiles(files), `${baseName()}-x${list.length}.zip`);
    });

  const downloadSheet = () =>
    run(async () => {
      if (!confirmDangerous()) return;
      const sheet = composeSheet(await exportSvgs(out.format !== 'svg'));
      downloadBlob(await exportBlob(sheet, out, style.bg), `${baseName()}-sheet.${extensionFor(out)}`);
    });

  const shareable = canShareFiles();
  const shareKey = $derived(`${verifyKey}|${JSON.stringify(out)}|${style.embedFont}`);

  async function outputFiles(format: OutputSettings['format']): Promise<File[]> {
    const o = { ...out, format };
    const list = await exportSvgs(format !== 'svg');
    const files: File[] = [];
    for (const [i, r] of list.entries()) {
      const name = list.length > 1 ? `${baseName()}-${i + 1}of${list.length}` : baseName();
      const blob = await exportBlob(r, o, style.bg);
      files.push(new File([blob], `${name}.${extensionFor(o)}`, { type: blob.type }));
    }
    return files;
  }

  const shareOutput = createSharer<OutputSettings['format']>(outputFiles);

  const share = () =>
    run(async () => {
      if (!confirmDangerous()) return;
      const outcome = await shareOutput(shareKey, out.format);
      if (outcome === 'retry') flash.show(t('output.shareRetry'), 'warn');
      else if (outcome === 'unsupported') flash.show(t('output.shareFailed'), 'error');
    });

  const copy = () =>
    run(async () => {
      const [first] = await exportSvgs(true);
      if (!first) return;
      const s = outputSize(first, { ...out, format: 'png' });
      try {
        await copyImage(await canvasToBlob(await svgToCanvas(first.svg, s.pxWidth, s.pxHeight), 'png'));
        flash.show(t('output.copied'));
      } catch {
        flash.show(t('output.copyFailed'), 'error');
      }
    });

  const copyData = () =>
    run(async () => {
      if (!app.payload.text) return;
      try {
        await copyText(app.payload.text);
        flash.show(t('output.copied'));
      } catch {
        flash.show(t('output.copyFailed'), 'error');
      }
    });

  const saveHistory = () =>
    run(async () => {
      if (!confirmDangerous()) return;
      const text = app.payload.text;
      const summary = text !== undefined ? text.slice(0, 120) : `${t('kind.binary')} ${app.payload.bytes?.length ?? 0} B`;
      await addHistory({
        id: newId(),
        createdAt: Date.now(),
        kind: app.kind,
        fields: $state.snapshot(app.fields[app.kind]) as Record<string, unknown>,
        symbol: { ...app.settings.symbol },
        style: { ...style },
        logoDataUrl: app.logoDataUrl,
        summary,
      });
      flash.show(t('output.saved'));
    });

  const runVerify = () =>
    run(async () => {
      if (pipe.status !== 'ok') return;
      const key = verifyKey;
      verify = { state: 'running', key };
      const { verifyImage, canvasImageData } = await import('../lib/verify');
      const [first] = await exportSvgs(true);
      const scale = Math.max(2, Math.ceil(600 / first.widthUnits));
      const canvas = await svgToCanvas(first.svg, first.widthUnits * scale, first.heightUnits * scale, '#ffffff');
      try {
        const r = await verifyImage(canvasImageData(canvas));
        if (!r) verify = { state: 'fail', key };
        else verify = { state: matchesPayload(r.text, r.bytes) ? 'ok' : 'mismatch', format: r.format, key };
      } catch {
        verify = { state: 'error', key };
      }
    });

  const loadTagWriter = lazy(() => import('./TagWriter.svelte'));
  let writingTag = $state(false);

  function applySuggestion(s: Suggestion) {
    if (s.type === 'version') app.updateSymbol({ version: s.version });
    else if (s.type === 'ecLevel') app.updateSymbol({ ecLevel: s.ecLevel, version: 'auto' });
    else if (s.type === 'structuredAppend') app.updateSymbol({ structuredAppend: s.count, version: 'auto' });
    else app.updateSymbol({ type: 'model2', version: 'auto' });
  }

  function suggestionText(s: Suggestion): string {
    if (s.type === 'version') return t('suggest.version', { version: versionLabel(app.settings.symbol.type, s.version) });
    if (s.type === 'ecLevel') return t('suggest.ecLevel', { ecLevel: s.ecLevel });
    if (s.type === 'structuredAppend') return t('suggest.structuredAppend', { count: s.count });
    return t('suggest.model2');
  }
</script>

<section class="card stack preview" aria-labelledby="preview-heading">
  <h2 id="preview-heading">{t('section.preview')}</h2>

  <div class={['canvas', { multi: svgs.length > 1 }]} aria-live="polite">
    {#if svgs.length}
      {#each svgs as s, i (i)}
        <!-- SVG is generated by renderSvg: all text is XML-escaped and colours are validated. -->
        <div class="symbol code-surface" {@attach codeSurface} role="img" aria-label={`QR ${i + 1}/${svgs.length}`}>{@html s.svg}</div>
      {/each}
    {:else}
      <div class="placeholder" aria-hidden="true">QR</div>
    {/if}
  </div>

  {#if pipe.status === 'ok'}
    {const sym = $derived(pipe.result.symbols[0])}
    <!-- The simple view leaves out the symbol details, but says when several codes are needed. -->
    {#if !simple || pipe.result.symbols.length > 1}
      <p class="status">
        {#if pipe.result.symbols.length > 1}
          {t('status.okAppend', {
            label: sym.spec.label,
            count: pipe.result.symbols.length,
            parity: (pipe.result.parity ?? 0).toString(16).padStart(2, '0').toUpperCase(),
          })}
        {:else}
          {t('status.ok', {
            label: sym.spec.label,
            mask: sym.mask,
            used: formatNumber(sym.usedBits),
            total: formatNumber(sym.spec.dataBits),
            percent: Math.round((sym.usedBits / sym.spec.dataBits) * 100),
          })}
        {/if}
      </p>
    {/if}
    <QrAutoVerify symbol={svgs[0]} {verifyKey} />
  {:else if pipe.status === 'too-long'}
    <div class="msg error stack" role="alert">
      <span>{t('status.tooLong', { need: formatNumber(pipe.requiredBits), max: formatNumber(pipe.availableBits) })}</span>
      {#if pipe.suggestions.length}
        <div class="row">
          <span>{t('status.suggest')}:</span>
          {#each pipe.suggestions as s (s.type)}
            <button type="button" class="btn small" onclick={() => applySuggestion(s)}>{suggestionText(s)}</button>
          {/each}
        </div>
      {/if}
    </div>
  {:else if pipe.status === 'charset'}
    <p class="msg error" role="alert">{t('status.charset')}</p>
  {:else if pipe.status === 'unsupported'}
    <p class="msg error" role="alert">{t(`symbol.unsupported.${pipe.feature}`)}</p>
  {/if}

  <div class="stack output">
    {#if simple}
      {#if size}<p class="muted">{t('output.simpleNote', { w: formatNumber(size.pxWidth), h: formatNumber(size.pxHeight) })}</p>{/if}
    {:else}
      <QrOutputOptions {out} {size} {tooLarge} {needsFont} />
    {/if}

    <div class={['row', { big: simple }]}>
      <button type="button" class="btn primary" disabled={!svgs.length || tooLarge} onclick={download} data-shortcut="save">{t(simple ? 'output.downloadPng' : 'output.download')}</button>
      {#if svgs.length > 1}
        <button type="button" class="btn" disabled={tooLarge} onclick={downloadAll}>{t(out.format === 'pdf' ? 'output.downloadAllPdf' : 'output.downloadAll')}</button>
        <button type="button" class="btn" onclick={downloadSheet}>{t('output.downloadSheet')}</button>
      {/if}
      <button type="button" class="btn" disabled={!svgs.length} onclick={print} data-shortcut="print">{t('output.print')}</button>
      <button type="button" class="btn" disabled={!svgs.length} onclick={copy} data-shortcut="copy">{t('output.copy')}</button>
      {#if shareable}<button type="button" class="btn" disabled={!svgs.length || tooLarge} onclick={share}>{t('output.share')}</button>{/if}
      {#if !simple}
        <button type="button" class="btn" disabled={!svgs.length || !app.payload.text} onclick={copyData}>{t('output.copyText')}</button>
        <button type="button" class="btn" disabled={!svgs.length} onclick={saveHistory}>{t('output.saveHistory')}</button>
      {/if}
      <!-- The simple view offers it only where NFC tags can be written. -->
      {#if !simple || nfcSupported()}<button type="button" class="btn" onclick={() => (writingTag = true)}>{t('tagWrite.title')}</button>{/if}
    </div>
    {#if flash.message}<p class="msg {flash.kind}" role="status">{flash.message}</p>{/if}
  </div>

  {#if !simple}
    <VerifyPanel {verify} currentKey={verifyKey} disabled={!svgs.length} failText={t('verify.fail')} onRun={runVerify} />
  {/if}
</section>

{#if writingTag}
  {#await loadTagWriter() then { default: TagWriter }}
    <TagWriter onClose={() => (writingTag = false)} />
  {:catch}
    <p class="msg error" role="alert">{t('app.loadError')}</p>
  {/await}
{/if}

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
    min-height: 220px;
  }
  .canvas.multi {
    grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
    gap: 12px;
  }
  .symbol {
    width: 100%;
    max-width: 320px;
    line-height: 0;
  }
  /* Two-column layout: shrink the symbol on short screens so the whole card stays in view. */
  @media (min-width: 861px) {
    .symbol {
      max-width: min(320px, max(160px, calc(100dvh - var(--ribbon-h, 0px) - 540px)));
    }
  }
  .symbol :global(svg) {
    width: 100%;
    height: auto;
  }
  .placeholder {
    font-size: 48px;
    font-weight: 700;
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
