<script lang="ts">
  import { app } from '../lib/app.svelte';
  import { formatNumber, t } from '../lib/i18n/index.svelte';
  import type { outputSize } from '../lib/render/output';
  import { LIMITS, type OutputSettings } from '../lib/settings';

  interface Props {
    out: OutputSettings;
    size: ReturnType<typeof outputSize> | null;
    tooLarge: boolean;
    needsFont: boolean;
  }
  let { out, size, tooLarge, needsFont }: Props = $props();

  function setOut<K extends keyof OutputSettings>(key: K, value: OutputSettings[K]) {
    app.updateOutput({ [key]: value } as Partial<OutputSettings>);
  }
</script>

<h3>{t('section.output')}</h3>
<div class="grid2">
  <div class="field">
    <span class="label" id="unit-label">{t('output.unit')}</span>
    <div class="segmented" role="group" aria-labelledby="unit-label">
      <button type="button" aria-pressed={out.unit === 'px'} onclick={() => setOut('unit', 'px')}>px</button>
      <button type="button" aria-pressed={out.unit === 'mm'} onclick={() => setOut('unit', 'mm')}>mm</button>
    </div>
  </div>
  <label class="field">
    <span>{t('output.format')}</span>
    <select value={out.format} onchange={(e) => setOut('format', e.currentTarget.value as OutputSettings['format'])}>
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
      <span>{t('output.modulePx')}</span>
      <input type="number" min={LIMITS.modulePx[0]} max={LIMITS.modulePx[1]} value={out.modulePx} onchange={(e) => setOut('modulePx', Number(e.currentTarget.value))} />
    </label>
  {:else}
    <label class="field">
      <span>{t('output.sizeMm')}</span>
      <input type="number" min={LIMITS.sizeMm[0]} max={LIMITS.sizeMm[1]} step="0.1" value={out.sizeMm} onchange={(e) => setOut('sizeMm', Number(e.currentTarget.value))} />
    </label>
    <label class="field">
      <span>{t('output.dpi')}</span>
      <input type="number" min={LIMITS.dpi[0]} max={LIMITS.dpi[1]} step="1" value={out.dpi} onchange={(e) => setOut('dpi', Number(e.currentTarget.value))} />
    </label>
  {/if}
  {#if out.format === 'jpeg' || out.format === 'webp'}
    <label class="field">
      <span>{t('output.quality')}: {Math.round(out.quality * 100)}</span>
      <input type="range" min="0.5" max="1" step="0.01" value={out.quality} oninput={(e) => setOut('quality', Number(e.currentTarget.value))} />
    </label>
  {/if}
  {#if out.format === 'svg' && needsFont}
    <label class="check">
      <input type="checkbox" checked={app.settings.style.embedFont} onchange={(e) => app.updateStyle({ embedFont: e.currentTarget.checked })} />
      {t('style.embedFont')}
    </label>
  {/if}
</div>
{#if out.format === 'pdf'}<p class="muted">{t(out.unit === 'mm' ? 'output.pdfNote' : 'output.pdfNotePx')}</p>{/if}
{#if out.format === 'eps'}<p class="muted">{t('output.epsNote')}</p>{/if}
{#if size}
  <p class="muted">
    {t('output.size', { w: formatNumber(size.pxWidth), h: formatNumber(size.pxHeight) })}
    {#if size.moduleMm !== null}· {t('output.moduleMm', { mm: size.moduleMm.toFixed(2) })}{/if}
  </p>
  {#if size.moduleMm !== null && size.moduleMm < LIMITS.minModuleMm}
    <p class="msg warn">{t('output.moduleTooSmall', { min: LIMITS.minModuleMm })}</p>
  {/if}
  {#if tooLarge}<p class="msg error">{t('output.tooLarge')}</p>{/if}
{/if}
{#if out.unit === 'px'}<p class="muted">{t('output.printPx')}</p>{/if}

<style>
  p {
    margin: 0;
  }
</style>
