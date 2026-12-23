<script lang="ts">
  import { HAS_ADDON } from '../lib/barcode';
  import { BARCODE_LIMITS, moduleSize, type barcodeSize, type BarcodeOutput } from '../lib/barcode/settings';
  import type { BarcodeState } from '../lib/barcode/state.svelte';
  import { formatNumber, t } from '../lib/i18n/index.svelte';

  interface Props {
    code: BarcodeState;
    out: BarcodeOutput;
    kind: Parameters<typeof moduleSize>[1];
    svg: { widthUnits: number; heightUnits: number } | null;
    size: ReturnType<typeof barcodeSize> | null;
    tooLarge: boolean;
  }
  let { code, out, kind, svg, size, tooLarge }: Props = $props();

  const type = $derived(code.settings.type);
  const mod = $derived(moduleSize(out, kind));
  const RETAIL_X = [0.264, 0.66];
  /** Japan Post: 8–11.5 pt, i.e. bar width 0.48–0.69 mm (0.6 mm at 10 pt). */
  const POSTAL_X = [0.48, 0.69];

  function setOut<K extends keyof BarcodeOutput>(key: K, value: BarcodeOutput[K]) {
    code.updateOutput({ [key]: value } as Partial<BarcodeOutput>);
  }

  const mm = (v: number) => (Math.round(v * 100) / 100).toFixed(2);
</script>

<h3>{t('section.output')}</h3>
<div class="grid2">
  <div class="field">
    <span class="label" id="bc-unit-label">{t('output.unit')}</span>
    <div class="segmented" role="group" aria-labelledby="bc-unit-label">
      <button type="button" aria-pressed={out.unit === 'px'} onclick={() => setOut('unit', 'px')}>px</button>
      <button type="button" aria-pressed={out.unit === 'mm'} onclick={() => setOut('unit', 'mm')}>mm</button>
    </div>
  </div>
  <label class="field">
    <span>{t('output.format')}</span>
    <select value={out.format} onchange={(e) => setOut('format', e.currentTarget.value as BarcodeOutput['format'])}>
      <option value="png">PNG</option>
      <option value="svg">SVG</option>
      <option value="jpeg">JPEG</option>
      <option value="webp">WebP</option>
      <option value="pdf">PDF</option>
      <option value="eps">EPS</option>
    </select>
  </label>
  {#if out.unit === 'px'}
    <label class="field">
      <span>{t(kind === 'matrix' ? 'barcode.output.matrixModulePx' : 'barcode.output.modulePx')}</span>
      <input
        type="number"
        min={BARCODE_LIMITS.modulePx[0]}
        max={kind === 'matrix' ? BARCODE_LIMITS.matrixModulePx[1] : BARCODE_LIMITS.modulePx[1]}
        value={mod.px}
        onchange={(e) => setOut(kind === 'matrix' ? 'matrixModulePx' : 'modulePx', Number(e.currentTarget.value))} />
    </label>
  {:else}
    <label class="field">
      <span>{t(kind === 'matrix' ? 'barcode.output.matrixModuleMm' : 'barcode.output.moduleMm')}</span>
      <input
        type="number"
        min={BARCODE_LIMITS.moduleMm[0]}
        max={BARCODE_LIMITS.moduleMm[1]}
        step="0.001"
        value={mod.mm}
        onchange={(e) => setOut(kind === 'matrix' ? 'matrixModuleMm' : 'moduleMm', Number(e.currentTarget.value))} />
    </label>
    <label class="field">
      <span>{t('output.dpi')}</span>
      <input
        type="number"
        min={BARCODE_LIMITS.dpi[0]}
        max={BARCODE_LIMITS.dpi[1]}
        value={out.dpi}
        onchange={(e) => setOut('dpi', Number(e.currentTarget.value))} />
    </label>
  {/if}
  {#if out.format === 'jpeg' || out.format === 'webp'}
    <label class="field">
      <span>{t('output.quality')}: {Math.round(out.quality * 100)}</span>
      <input type="range" min="0.5" max="1" step="0.01" value={out.quality} oninput={(e) => setOut('quality', Number(e.currentTarget.value))} />
    </label>
  {/if}
</div>

{#if out.format === 'pdf'}<p class="muted">{t(out.unit === 'mm' ? 'output.pdfNote' : 'output.pdfNotePx')}</p>{/if}
{#if out.format === 'eps'}<p class="muted">{t('output.epsNote')}</p>{/if}
{#if size && svg}
  <p class="muted">
    {t('output.size', { w: formatNumber(size.pxWidth), h: formatNumber(size.pxHeight) })}
    {#if out.unit === 'mm'}· {t('barcode.output.physical', { w: mm(svg.widthUnits * mod.mm), h: mm(svg.heightUnits * mod.mm) })}{/if}
  </p>
  {#if size.rasterModuleMm !== null && out.format !== 'svg'}
    <p class="muted">{t('barcode.output.dots', { dots: size.dotsPerModule, mm: size.rasterModuleMm.toFixed(3) })}</p>
    {#if Math.abs(size.rasterModuleMm - mod.mm) > 0.0005}
      <p class="msg warn">{t('barcode.output.dotsAdjusted', { mm: size.rasterModuleMm.toFixed(3) })}</p>
    {/if}
  {/if}
  {#if out.unit === 'mm' && (HAS_ADDON.has(type) || type === 'bookjan') && (mod.mm < RETAIL_X[0] || mod.mm > RETAIL_X[1])}
    <p class="msg warn">{t('barcode.output.retailRange')}</p>
  {:else if out.unit === 'mm' && type === 'japanpost' && (mod.mm < POSTAL_X[0] || mod.mm > POSTAL_X[1])}
    <p class="msg warn">{t('barcode.output.postalRange')}</p>
  {/if}
  {#if tooLarge}<p class="msg error">{t('output.tooLarge')}</p>{/if}
{/if}
{#if out.unit === 'px'}<p class="muted">{t('output.printPx')}</p>{/if}

<style>
  p {
    margin: 0;
  }
</style>
