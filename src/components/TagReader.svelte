<script lang="ts">
  import { onDestroy } from 'svelte';
  import { copyText } from '../lib/export/download';
  import { t } from '../lib/i18n/index.svelte';
  import { createReader, nfcError, nfcSupported, readerOutcome, readRecords, type NdefReadingEvent } from '../lib/nfc';
  import type { ScanOutcome } from '../lib/scan';
  import { scanLog } from '../lib/scanLogState.svelte';
  import ScanResult from './ScanResult.svelte';

  const supported = nfcSupported();

  let session: AbortController | null = $state.raw(null);
  let error = $state('');
  let results: ScanOutcome[] = $state.raw([]);
  /** UID of the tag shown, '' for reads from an RFID reader. */
  let serial = $state('');
  let copied = $state(false);
  let line = $state('');

  function show(outcomes: ScanOutcome[], uid = '') {
    error = '';
    copied = false;
    serial = uid;
    results = outcomes;
    for (const o of outcomes) scanLog.record(o);
  }

  function onReading(e: Event) {
    const { serialNumber, message } = e as NdefReadingEvent;
    const uid = serialNumber.toUpperCase();
    const outcomes = readRecords(message.records);
    show(outcomes, uid);
    if (outcomes.length) return;
    // An empty tag can still be told apart by its UID.
    if (uid) scanLog.record({ text: uid, format: 'NFC UID' });
    else error = t('nfc.empty');
  }

  // Reading goes on until the user stops it: once it ends, Android opens the tag that is still
  // touching the phone by itself.
  async function start() {
    scanLog.unlockAudio();
    show([]);
    const next = new AbortController();
    session = next;
    try {
      const reader = createReader();
      reader.addEventListener('reading', onReading, { signal: next.signal });
      reader.addEventListener(
        'readingerror',
        () => {
          show([]);
          error = t('nfc.unreadable');
        },
        { signal: next.signal },
      );
      await reader.scan({ signal: next.signal });
    } catch (e) {
      // Stopped by the user while the permission prompt was open.
      if (next.signal.aborted) return;
      stop();
      error = t(`nfc.error.${nfcError(e)}`);
    }
  }

  function stop() {
    session?.abort();
    session = null;
  }

  onDestroy(stop);

  function onLine(e: SubmitEvent) {
    e.preventDefault();
    const outcome = readerOutcome(line);
    line = '';
    if (!outcome) return;
    scanLog.unlockAudio();
    show([outcome]);
  }

  async function copySerial() {
    try {
      await copyText(serial);
      copied = true;
    } catch {
      error = t('output.copyFailed');
    }
  }
</script>

<section class="card stack" aria-labelledby="tag-heading">
  <h2 id="tag-heading">{t('nfc.title')}</h2>
  {#if supported}
    <div class="row">
      {#if session}
        <button type="button" class="btn" onclick={stop}>{t('nfc.stop')}</button>
      {:else}
        <button type="button" class="btn primary" onclick={start}>{t('nfc.start')}</button>
      {/if}
    </div>
    <p class="muted" role="status">{session ? t('nfc.waiting') : t('nfc.hint')}</p>
  {:else}
    <p class="muted">{t('nfc.unsupported')}</p>
  {/if}

  <form class="stack" onsubmit={onLine}>
    <label class="field">
      <span>{t('rfid.label')}</span>
      <input
        type="text"
        bind:value={line}
        maxlength="4096"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        enterkeyhint="done"
        aria-describedby="rfid-hint" />
    </label>
    <p id="rfid-hint" class="muted">{t('rfid.hint')}</p>
  </form>

  <div role="status" aria-live="polite">
    {#if error}<p class="msg error">{error}</p>{/if}
  </div>
  {#if serial}
    <div class="row">
      <span>{t('nfc.serial')}: <code>{serial}</code></span>
      <button type="button" class="btn small" onclick={copySerial}>{copied ? t('output.copied') : t('nfc.copySerial')}</button>
    </div>
    {#if !results.length}<p class="muted">{t('nfc.empty')}</p>{/if}
  {/if}
  {#each results as result, i (i)}
    <ScanResult {result} onCopyError={() => (error = t('output.copyFailed'))} />
  {/each}
</section>

<style>
  p {
    margin: 0;
  }
  code {
    overflow-wrap: anywhere;
  }
</style>
