<script lang="ts">
  import { BARCODE_LABELS, encodeBarcode, IS_MATRIX, SAMPLE_VALUES } from '../lib/barcode';
  import { renderBarcodeSvg } from '../lib/barcode/render';
  import { barcodeSize } from '../lib/barcode/settings';
  import type { BarcodeState } from '../lib/barcode/state.svelte';
  import { BATCH_LIMIT, CSV_MAX_BYTES, readCsvFile, itemsFromCsv, itemsFromLines, serialLines, type BatchItem, type SerialSpec } from '../lib/batch';
  import { launchedCsv } from '../lib/launchFiles.svelte';
  import { exportSized, extensionFor, pdfSource, svgsToPdf, type PdfSource } from '../lib/compose';
  import { downloadBlob, zipFiles } from '../lib/export/download';
  import { formatNumber, t } from '../lib/i18n/index.svelte';
  import { fontDataUrl } from '../lib/render/font';
  import { keepAcrossUpdate } from '../lib/updateDraft';
  import { onDestroy } from 'svelte';

  let { code }: { code: BarcodeState } = $props();

  let mode: 'lines' | 'csv' = $state('lines');
  let input = $state('');
  let running = $state(false);
  let cancelled = false;
  let done = $state(0);
  let total = $state(0);
  let result = $state('');
  let failures: string[] = $state([]);
  let serial: SerialSpec = $state({ prefix: '', suffix: '', start: 1, step: 1, count: 10, digits: 4 });

  const matrix = $derived(IS_MATRIX.has(code.settings.type));
  const prefix = $derived(matrix ? 'datamatrix' : 'barcode');
  const parsed = $derived(mode === 'lines' ? itemsFromLines(input, prefix) : itemsFromCsv(input, prefix));
  const items: BatchItem[] = $derived(Array.isArray(parsed) ? parsed : []);
  const sample = $derived(SAMPLE_VALUES[code.settings.type]);

  onDestroy(
    keepAcrossUpdate(
      'barcodeBatch',
      () => ({ mode, input }),
      (saved) => {
        if (saved.mode === 'csv') mode = 'csv';
        if (typeof saved.input === 'string') input = saved.input;
      },
    ),
  );

  let csvError = $state('');

  function useCsv(text: string | 'tooLarge') {
    csvError = text === 'tooLarge' ? t('batch.csvTooLarge', { mb: CSV_MAX_BYTES / 1024 / 1024 }) : '';
    if (text === 'tooLarge') return;
    input = text;
    mode = 'csv';
  }

  async function loadCsv(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (file) useCsv(await readCsvFile(file));
  }

  // A CSV opened with the installed app (file handling).
  $effect(() => {
    if (launchedCsv.text === null) return;
    useCsv(launchedCsv.text);
    launchedCsv.text = null;
  });

  function fillSerial() {
    mode = 'lines';
    input = serialLines($state.snapshot(serial)).join('\n');
  }

  /** With PDF output: one file with a page per row instead of a ZIP. */
  let onePdf = $state(true);

  async function generate() {
    if (items.length === 0 || items.length > BATCH_LIMIT) return;
    running = true;
    cancelled = false;
    done = 0;
    total = items.length;
    result = '';
    failures = [];
    const { type, options, style, output } = $state.snapshot(code.settings);
    const font = style.showText && style.font === 'jetbrains' ? await fontDataUrl() : null;
    const files: { name: string; blob: Blob }[] = [];
    const pdfPages: PdfSource[] = [];
    const merge = onePdf && output.format === 'pdf';
    for (const [i, item] of items.entries()) {
      if (cancelled) break;
      const r = encodeBarcode(type, item.content, options);
      if (!r.ok) {
        failures.push(t('batch.failedRow', { row: item.row, reason: t(r.error, r.params) }));
      } else {
        try {
          const svg = renderBarcodeSvg(r.symbol, style, font);
          const size = barcodeSize(svg, output, r.symbol.kind);
          if (merge) {
            pdfPages.push(pdfSource(svg.svg, size, output.unit === 'mm' ? output.dpi : undefined));
          } else {
            const blob = await exportSized(svg.svg, size, output.format, output.unit === 'mm' ? output.dpi : undefined, output.quality, style.bg);
            files.push({ name: `${item.filename}.${extensionFor(output)}`, blob });
          }
        } catch (e) {
          failures.push(t('batch.failedRow', { row: item.row, reason: t(e instanceof RangeError ? 'output.tooLarge' : 'verify.error') }));
        }
      }
      done++;
      // Let the progress bar and the cancel button respond.
      if (i % 10 === 9) await new Promise((res) => setTimeout(res, 0));
    }
    if (cancelled) {
      result = t('batch.cancelled');
    } else {
      if (files.length) downloadBlob(await zipFiles(files), `${prefix}-batch-${files.length}.zip`);
      if (pdfPages.length) downloadBlob(await svgsToPdf(pdfPages), `${prefix}-batch-${pdfPages.length}.pdf`);
      result = t('batch.done', { ok: files.length + pdfPages.length, failed: failures.length });
    }
    running = false;
  }
</script>

<section class="card stack" aria-labelledby="barcode-batch-heading">
  <h2 id="barcode-batch-heading">{t(matrix ? 'barcode.batch.titleMatrix' : 'barcode.batch.title')}</h2>
  <p class="muted">{t('barcode.batch.hint', { max: formatNumber(BATCH_LIMIT) })}</p>
  <p class="current">{t('barcode.batch.current', { type: BARCODE_LABELS[code.settings.type] })}</p>

  <details class="serial">
    <summary>{t('barcode.batch.serial')}</summary>
    <div class="stack inner">
      <div class="grid3">
        <label class="field">
          <span>{t('barcode.batch.prefix')}</span>
          <input type="text" maxlength="40" autocomplete="off" bind:value={serial.prefix} />
        </label>
        <label class="field">
          <span>{t('barcode.batch.start')}</span>
          <input type="number" step="1" bind:value={serial.start} />
        </label>
        <label class="field">
          <span>{t('barcode.batch.step')}</span>
          <input type="number" step="1" bind:value={serial.step} />
        </label>
        <label class="field">
          <span>{t('barcode.batch.count')}</span>
          <input type="number" min="1" max={BATCH_LIMIT} step="1" bind:value={serial.count} />
        </label>
        <label class="field">
          <span>{t('barcode.batch.digits')}</span>
          <input type="number" min="0" max="20" step="1" bind:value={serial.digits} />
        </label>
        <label class="field">
          <span>{t('barcode.batch.suffix')}</span>
          <input type="text" maxlength="40" autocomplete="off" bind:value={serial.suffix} />
        </label>
      </div>
      <div class="row">
        <button type="button" class="btn small" onclick={fillSerial}>{t('barcode.batch.fill')}</button>
        <span class="muted">{serialLines({ ...serial, count: 1 })[0] ?? ''} …</span>
      </div>
    </div>
  </details>

  <div class="row">
    <div class="segmented" role="group" aria-label={t('batch.mode')}>
      <button type="button" aria-pressed={mode === 'lines'} onclick={() => (mode = 'lines')}>{t('batch.modeLines')}</button>
      <button type="button" aria-pressed={mode === 'csv'} onclick={() => (mode = 'csv')}>{t('batch.modeCsv')}</button>
    </div>
    <label class="btn small">
      {t('batch.loadCsv')}
      <input type="file" accept=".csv,text/csv" class="sr-only" onchange={loadCsv} />
    </label>
  </div>

  {#if csvError}<p class="msg error" role="alert">{csvError}</p>{/if}

  <label class="field">
    <span>{t('batch.input')}</span>
    <textarea rows="10" spellcheck="false" bind:value={input} placeholder={mode === 'csv' ? `content,filename\n${sample},item-1` : sample}></textarea>
  </label>

  {#if parsed === 'missing-content'}
    <p class="msg error">{t('batch.csvMissing')}</p>
  {:else}
    <p class="muted">{t('batch.count', { count: formatNumber(items.length) })}</p>
    {#if items.length > BATCH_LIMIT}<p class="msg error">{t('batch.tooMany', { max: formatNumber(BATCH_LIMIT) })}</p>{/if}
  {/if}

  {#if code.settings.output.format === 'pdf'}
    <label class="check">
      <input type="checkbox" bind:checked={onePdf} />
      {t('batch.onePdf')}
    </label>
  {/if}

  <div class="row">
    <button type="button" class="btn primary" disabled={running || items.length === 0 || items.length > BATCH_LIMIT} onclick={generate}>
      {t(onePdf && code.settings.output.format === 'pdf' ? 'batch.generatePdf' : 'batch.generate')}
    </button>
    {#if running}
      <button type="button" class="btn" onclick={() => (cancelled = true)}>{t('batch.cancel')}</button>
      <progress max={total} value={done} aria-label={t('batch.progress', { done, total })}></progress>
      <span class="muted">{t('batch.progress', { done, total })}</span>
    {/if}
  </div>
  <div role="status" aria-live="polite">
    {#if result}<p class="msg ok">{result}</p>{/if}
  </div>
  {#if failures.length}
    <ul class="failures">
      {#each failures.slice(0, 50) as f, i (i)}<li>{f}</li>{/each}
    </ul>
  {/if}
</section>

<style>
  p {
    margin: 0;
  }
  .current {
    font-size: 13px;
    font-weight: 600;
  }
  .serial {
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 8px 12px;
  }
  .serial summary {
    cursor: pointer;
    font-weight: 600;
    font-size: 13px;
  }
  .inner {
    margin-top: 10px;
  }
  .grid3 {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
    gap: 10px;
  }
  progress {
    flex: 1;
    min-width: 120px;
  }
  .failures {
    margin: 0;
    padding-left: 18px;
    color: var(--error);
    font-size: 12px;
  }
</style>
