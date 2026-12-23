<script lang="ts" module>
  export interface VerifyState {
    state: 'idle' | 'running' | 'ok' | 'mismatch' | 'fail' | 'error';
    format?: string;
    /** Identifies the code that was checked, to tell when the result is out of date. */
    key?: string;
  }
</script>

<script lang="ts">
  import { t } from '../lib/i18n/index.svelte';

  interface Props {
    verify: VerifyState;
    currentKey: string;
    disabled: boolean;
    failText: string;
    /** Shown instead of a result when this code cannot be checked. */
    unsupportedText?: string;
    onRun: () => void;
  }
  let { verify, currentKey, disabled, failText, unsupportedText, onRun }: Props = $props();
</script>

<div class="stack">
  <div class="row">
    <h3>{t('verify.title')}</h3>
    <button type="button" class="btn small" disabled={disabled || verify.state === 'running'} onclick={onRun}>
      {verify.state === 'running' ? t('verify.running') : t('verify.run')}
    </button>
  </div>
  <div role="status" aria-live="polite">
    {#if unsupportedText}
      <p class="muted">{unsupportedText}</p>
    {:else if verify.state !== 'idle' && verify.state !== 'running' && verify.key !== currentKey}
      <p class="muted">{t('verify.stale')}</p>
    {:else if verify.state === 'ok'}
      <p class="msg ok">{t('verify.ok', { format: verify.format ?? '' })}</p>
    {:else if verify.state === 'mismatch'}
      <p class="msg warn">{t('verify.mismatch')}</p>
    {:else if verify.state === 'fail'}
      <p class="msg error">{failText}</p>
    {:else if verify.state === 'error'}
      <p class="msg error">{t('verify.error')}</p>
    {/if}
  </div>
</div>

<style>
  p {
    margin: 0;
  }
</style>
