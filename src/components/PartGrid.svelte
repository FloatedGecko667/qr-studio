<script lang="ts">
  import { t } from '../lib/i18n/index.svelte';
  import { received, type PartialSequence } from '../lib/scan';

  /** Which symbols of a structured-append sequence have been read; `current` is highlighted. */
  let { partial: p, current }: { partial: PartialSequence; current: number } = $props();
</script>

<ol class="cells" aria-label={t('scan.progress', { found: received(p).length, total: p.total })}>
  {#each Array.from({ length: p.total }, (_, i) => i) as i (i)}
    <li class:have={p.parts[i] !== undefined} class:current={i === current} title={t(p.parts[i] !== undefined ? 'scan.cellRead' : 'scan.cellMissing', { n: i + 1 })}>
      {i + 1}
    </li>
  {/each}
</ol>

<style>
  .cells {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .cells li {
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    border-radius: 6px;
    border: 1px dashed var(--border);
    color: var(--text-2);
    font-size: 12px;
    font-weight: 700;
  }
  .cells li.have {
    border: 1px solid var(--accent);
    background: var(--accent);
    color: var(--accent-text);
  }
  .cells li.current {
    outline: 3px solid var(--ok);
    outline-offset: 1px;
  }
</style>
