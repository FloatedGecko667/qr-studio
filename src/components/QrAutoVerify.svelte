<script lang="ts">
  import { t } from '../lib/i18n/index.svelte';
  import { matchesPayload } from '../lib/qrVerify';
  import { svgToCanvas } from '../lib/render/raster';
  import type { SvgResult } from '../lib/render/svg';

  /** `symbol` is the first symbol of the code shown, `verifyKey` identifies the whole code. */
  let { symbol, verifyKey }: { symbol: SvgResult | undefined; verifyKey: string } = $props();

  // Automatic check: shortly after the code changes, decode it in a worker (shapes, colours and
  // logos can make a code unreadable; this says so without the user asking).
  const AUTO_DELAY_MS = 600;
  let auto: { key: string; state: 'running' | 'ok' | 'mismatch' | 'fail' | 'error' } | null = $state(null);
  $effect(() => {
    const key = verifyKey;
    const first = symbol;
    if (!first) {
      auto = null;
      return;
    }
    const timer = setTimeout(async () => {
      auto = { key, state: 'running' };
      try {
        const [{ canvasImageData, QR_FORMATS }, { decodeInWorker }] = await Promise.all([import('../lib/verify'), import('../lib/autoVerify')]);
        const scale = Math.max(2, Math.ceil(600 / first.widthUnits));
        const canvas = await svgToCanvas(first.svg, first.widthUnits * scale, first.heightUnits * scale, '#ffffff');
        const r = await decodeInWorker(canvasImageData(canvas), QR_FORMATS);
        if (auto?.key !== key) return;
        const [hit] = r.results;
        auto = { key, state: r.error ? 'error' : !hit ? 'fail' : matchesPayload(hit.text, hit.bytes) ? 'ok' : 'mismatch' };
      } catch {
        if (auto?.key === key) auto = { key, state: 'error' };
      }
    }, AUTO_DELAY_MS);
    return () => clearTimeout(timer);
  });
</script>

<p class="auto" role="status" aria-live="polite">
  {#if auto?.key === verifyKey && auto.state !== 'running' && auto.state !== 'error'}
    <span class={`auto-${auto.state}`}>{t(`autoVerify.${auto.state}`)}</span>
  {:else}
    <span class="muted">{t('autoVerify.running')}</span>
  {/if}
</p>

<style>
  p {
    margin: 0;
  }
  .auto {
    font-size: 13px;
    font-weight: 600;
  }
  .auto-ok {
    color: var(--ok);
  }
  .auto-mismatch {
    color: var(--warn);
  }
  .auto-fail {
    color: var(--error);
  }
</style>
