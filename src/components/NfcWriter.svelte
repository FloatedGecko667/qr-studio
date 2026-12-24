<script lang="ts">
  import { onDestroy } from 'svelte';
  import { app } from '../lib/app.svelte';
  import { formatNumber, t } from '../lib/i18n/index.svelte';
  import { createReader, nfcError, nfcSupported, readRecords, type NdefReadingEvent } from '../lib/nfc';
  import { TAGS, tagMessage, writeError } from '../lib/nfcWrite';
  import { newId } from '../lib/storage/records';

  type Phase = 'idle' | 'waiting' | 'occupied' | 'overwriting' | 'done';

  const supported = nfcSupported();
  const uid = `${newId()}@qr-studio`;
  const message = $derived(tagMessage(app.payload, app.kind, app.settings.locale, uid));
  const fits = $derived(message ? TAGS.filter((tag) => tag.bytes >= message.bytes).map((tag) => tag.name) : []);

  let phase: Phase = $state('idle');
  let error = $state('');
  /** What the tag held when it was last touched, shown before overwriting it. */
  let current = $state('');
  let session: AbortController | null = null;
  let reader: ReturnType<typeof createReader> | null = null;

  function onReading(e: Event) {
    current = readRecords((e as NdefReadingEvent).message.records)
      .map((o) => o.text)
      .join('\n');
  }

  /**
   * Reading stays on until the dialog closes or the user stops: it settles the permission before
   * writing, shows what a tag holds, and keeps Android from opening the tag after the write.
   */
  async function connect(signal: AbortSignal): Promise<boolean> {
    if (reader) return true;
    try {
      const next = createReader();
      next.addEventListener('reading', onReading, { signal });
      await next.scan({ signal });
      if (signal.aborted) return false;
      reader = next;
      return true;
    } catch (e) {
      if (signal.aborted) return false;
      const reason = nfcError(e);
      stop();
      error = t(reason === 'failed' ? 'nfcWrite.error.failed' : `nfc.error.${reason}`);
      return false;
    }
  }

  async function write(overwrite: boolean) {
    if (!message) return;
    if (app.payload.warnings.includes('payload.url.dangerous') && !confirm(t('payload.dangerousConfirm'))) return;
    error = '';
    if (!overwrite) current = '';
    phase = overwrite ? 'overwriting' : 'waiting';
    session ??= new AbortController();
    const { signal } = session;
    if (!(await connect(signal)) || !reader) return;
    try {
      await reader.write({ records: [message.record] }, { overwrite, signal });
      if (!signal.aborted) phase = 'done';
    } catch (e) {
      if (signal.aborted) return;
      const reason = writeError(e);
      phase = reason === 'occupied' ? 'occupied' : 'idle';
      if (reason === 'off') error = t('nfc.error.off');
      else if (reason !== 'occupied') error = t(`nfcWrite.error.${reason}`);
    }
  }

  function stop() {
    session?.abort();
    session = null;
    reader = null;
    phase = 'idle';
  }

  onDestroy(stop);
</script>

{#if !message}
  <p class="msg warn">{t('nfcWrite.noContent')}</p>
{:else}
  <div class="stack">
    <h3>{t('nfcWrite.content')}</h3>
    <pre>{app.payload.text ?? t(`kind.${app.kind}`)}</pre>
    <p class="muted">
      {t('nfcWrite.size', { bytes: formatNumber(message.bytes) })}
      {#if fits.length}· {t('nfcWrite.fits', { tags: fits.join(' / ') })}{/if}
    </p>
    {#if !fits.length}<p class="msg warn">{t('nfcWrite.tooBig', { max: formatNumber(TAGS[TAGS.length - 1].bytes) })}</p>{/if}
    {#if message.wifiAsText}<p class="msg warn">{t('nfcWrite.wifiAsText')}</p>{/if}
  </div>
{/if}

{#if !supported}
  <p class="msg warn">{t('nfcWrite.unsupported')}</p>
{:else}
  <div role="status" aria-live="polite" class="stack">
    {#if error}
      <p class="msg error">{error}</p>
    {:else if phase === 'waiting'}
      <p class="msg warn">{t('nfcWrite.waiting')}</p>
    {:else if phase === 'overwriting'}
      <p class="msg warn">{t('nfcWrite.overwriting')}</p>
    {:else if phase === 'done'}
      <p class="msg ok">{t('nfcWrite.done')}</p>
    {:else if phase === 'occupied'}
      <p class="msg warn">{t('nfcWrite.occupied')}</p>
      {#if current}
        <h3>{t('nfcWrite.current')}</h3>
        <pre>{current}</pre>
      {/if}
    {:else}
      <p class="muted">{t('nfcWrite.hint')}</p>
    {/if}
  </div>
  <div class="row">
    {#if phase === 'waiting' || phase === 'overwriting'}
      <button type="button" class="btn" onclick={stop}>{t('nfcWrite.cancel')}</button>
    {:else if phase === 'occupied'}
      <button type="button" class="btn danger" onclick={() => write(true)}>{t('nfcWrite.overwrite')}</button>
      <button type="button" class="btn" onclick={() => write(false)}>{t('nfcWrite.again')}</button>
    {:else}
      <button type="button" class="btn primary" disabled={!message} onclick={() => write(false)}>
        {t(phase === 'done' ? 'nfcWrite.again' : 'nfcWrite.start')}
      </button>
    {/if}
  </div>
{/if}

<style>
  p {
    margin: 0;
  }
  pre {
    margin: 0;
    padding: 8px 10px;
    max-height: 8em;
    overflow: auto;
    border-radius: 8px;
    background: var(--surface-2);
    font: inherit;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
