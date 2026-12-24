<script lang="ts">
  import { t } from '../lib/i18n/index.svelte';
  import NfcWriter from './NfcWriter.svelte';
  import RfidWriter from './RfidWriter.svelte';

  /** Rendered while open; closing it also ends any write in progress. */
  let { onClose }: { onClose: () => void } = $props();
  let kind: 'nfc' | 'rfid' = $state('nfc');
</script>

<dialog {@attach (el) => el.showModal()} onclose={onClose} aria-labelledby="tag-write-heading">
  <div class="stack">
    <h2 id="tag-write-heading">{t('tagWrite.title')}</h2>
    <div class="segmented" role="group" aria-label={t('tagWrite.kind')}>
      <button type="button" aria-pressed={kind === 'nfc'} onclick={() => (kind = 'nfc')}>NFC</button>
      <button type="button" aria-pressed={kind === 'rfid'} onclick={() => (kind = 'rfid')}>RFID (UHF)</button>
    </div>
    {#if kind === 'nfc'}<NfcWriter />{:else}<RfidWriter />{/if}
    <form method="dialog"><button class="btn">{t('app.close')}</button></form>
  </div>
</dialog>

<style>
  dialog {
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--text);
    width: min(520px, calc(100vw - 32px));
    max-height: calc(100dvh - 48px);
    padding: 20px;
  }
  dialog::backdrop {
    background: rgb(0 0 0 / 45%);
  }
</style>
