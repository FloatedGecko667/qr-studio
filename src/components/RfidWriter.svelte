<script lang="ts">
  import { parseEpc } from '../lib/epc';
  import { t } from '../lib/i18n/index.svelte';

  // The screen only: connecting and writing need the protocol of a specific reader, so those
  // buttons stay disabled until one is chosen.
  let current = $state('');
  let next = $state('');
</script>

{#snippet epcField(id: string, label: string, value: string, onInput: (v: string) => void)}
  {const epc = $derived(parseEpc(value))}
  <div class="stack epc">
    <label class="field">
      <span>{label}</span>
      <input
        type="text"
        {value}
        oninput={(e) => onInput(e.currentTarget.value)}
        maxlength="200"
        autocomplete="off"
        autocapitalize="characters"
        spellcheck="false"
        aria-invalid={epc.status === 'hex' || epc.status === 'length'}
        aria-describedby={`${id}-note`} />
    </label>
    <p id={`${id}-note`} class={{ muted: true, bad: epc.status === 'hex' || epc.status === 'length' }} role="status">
      {#if epc.status === 'ok'}{t('rfidWrite.bits', { bits: epc.bits })}
      {:else if epc.status === 'empty'}{t('rfidWrite.epcHint')}
      {:else}{t(`rfidWrite.error.${epc.status}`)}{/if}
    </p>
  </div>
{/snippet}

<p class="msg warn">{t('rfidWrite.preparing')}</p>
<div class="row">
  <span>{t('rfidWrite.reader')}: <strong>{t('rfidWrite.disconnected')}</strong></span>
  <button type="button" class="btn small" disabled>{t('rfidWrite.connect')}</button>
</div>
{@render epcField('epc-current', t('rfidWrite.current'), current, (v) => (current = v))}
{@render epcField('epc-new', t('rfidWrite.new'), next, (v) => (next = v))}
<div class="row">
  <button type="button" class="btn primary" disabled>{t('rfidWrite.start')}</button>
</div>

<style>
  p {
    margin: 0;
  }
  .epc {
    gap: 4px;
  }
  .bad {
    color: var(--error);
  }
</style>
