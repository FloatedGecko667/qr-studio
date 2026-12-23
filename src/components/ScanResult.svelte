<script lang="ts">
  import { copyText, downloadBlob } from '../lib/export/download';
  import { t } from '../lib/i18n/index.svelte';
  import { detectImage, extensionForMime } from '../lib/imageData';
  import type { ScanOutcome } from '../lib/scan';
  import ScanActions from './ScanActions.svelte';

  let { result, onCopyError }: { result: ScanOutcome; onCopyError: () => void } = $props();

  let copied = $state(false);
  const image = $derived(detectImage(result.bytes, result.text));
  const imageUrl = $derived(image ? URL.createObjectURL(new Blob([image.bytes as Uint8Array<ArrayBuffer>], { type: image.mime })) : null);
  $effect(() => {
    const url = imageUrl;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  });

  function saveImage() {
    if (!image) return;
    downloadBlob(new Blob([image.bytes as Uint8Array<ArrayBuffer>], { type: image.mime }), `scanned.${extensionForMime(image.mime)}`);
  }

  async function copy() {
    try {
      await copyText(result.text);
      copied = true;
      setTimeout(() => (copied = false), 2000);
    } catch {
      onCopyError();
    }
  }
</script>

<div class="result stack">
  <div class="row meta">
    <span class="badge">{result.format}</span>
    {#if result.parts > 1}<span class="badge">{t('scan.parts', { n: result.parts })}</span>{/if}
    {#if result.compressed}<span class="badge">{t('scan.inflated')}</span>{/if}
  </div>
  {#if image && imageUrl}
    <img class="scanned code-surface" src={imageUrl} alt={t('scan.imageAlt')} />
    <p class="muted">{t('scan.image', { mime: image.mime, encoding: image.encoding, n: image.bytes.length })}</p>
  {:else}
    <pre>{result.text}</pre>
  {/if}
  <div class="row">
    {#if image}<button type="button" class="btn small primary" onclick={saveImage}>{t('scan.saveImage')}</button>{/if}
    <button type="button" class="btn small" onclick={copy}>{copied ? t('output.copied') : t('output.copyText')}</button>
  </div>
  {#if !image}<ScanActions text={result.text} />{/if}
</div>

<style>
  p {
    margin: 0;
  }
  .result {
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 12px;
  }
  .scanned {
    max-width: 100%;
    max-height: 50vh;
    align-self: start;
    border: 1px solid var(--border);
    border-radius: 6px;
    image-rendering: pixelated;
  }
  pre {
    margin: 0;
    white-space: pre-wrap;
    word-break: break-all;
    font-family: inherit;
    font-size: 13px;
    max-height: 40vh;
    overflow: auto;
  }
  .badge {
    font-size: 11px;
    padding: 2px 8px;
    border-radius: 999px;
    background: var(--surface-2);
    color: var(--text-2);
    font-weight: 600;
  }
</style>
