<script lang="ts">
  import { t } from '../lib/i18n/index.svelte';
  import { missing, partialView, received, type PartialSequence } from '../lib/scan';
  import { gapLabel, positions } from '../lib/scanText';
  import PartGrid from './PartGrid.svelte';

  interface Props {
    partials: PartialSequence[];
    /** The symbol read most recently. */
    lastRead: { key: string; index: number } | null;
    /** The sequence whose text is shown. */
    viewKey: string | null;
    onCopy: (p: PartialSequence) => void;
    onDiscard: (p: PartialSequence) => void;
  }
  let { partials, lastRead, viewKey = $bindable(), onCopy, onDiscard }: Props = $props();

  const viewed = $derived(viewKey ? partials.find((p) => p.key === viewKey) : undefined);
  const view = $derived(viewed ? partialView(viewed) : null);
</script>

<div class="stack partials">
  <h3>{t('scan.partialTitle')}</h3>
  <p class="muted">{t('scan.partialHint')}</p>
  {#each partials as p (p.key)}
    <div class="partial stack">
      <div class="row meta">
        <span class="badge">{p.format}</span>
        <span class="badge">{t('scan.progress', { found: received(p).length, total: p.total })}</span>
        <time class="muted" datetime={new Date(p.updatedAt).toISOString()}>{new Date(p.updatedAt).toLocaleString()}</time>
      </div>
      <PartGrid partial={p} current={lastRead?.key === p.key ? lastRead.index : -1} />
      <p class="muted">{t('scan.missingList', { list: positions(missing(p)) })}</p>
      <div class="row">
        <button type="button" class="btn small" aria-expanded={viewKey === p.key} onclick={() => (viewKey = viewKey === p.key ? null : p.key)}>
          {viewKey === p.key ? t('scan.hidePartial') : t('scan.showPartial')}
        </button>
        <button type="button" class="btn small" onclick={() => onCopy(p)}>{t('scan.copyPartial')}</button>
        <button type="button" class="btn small danger" onclick={() => onDiscard(p)}>{t('scan.discard')}</button>
      </div>
      {#if viewKey === p.key && view}
        {#if view.compressed}<p class="msg warn">{t('scan.partialCompressed')}</p>{/if}
        {#if view.undecodable}
          <p class="msg warn">{t('scan.partialUndecodable')}</p>
        {:else if view.segments.every((seg) => seg.kind === 'missing' || seg.text === '')}
          <p class="muted">{t('scan.partialEmpty')}</p>
        {/if}
        <pre class="partial-text">{#each view.segments as seg, i (i)}{#if seg.kind === 'text'}{seg.text}{:else}<span class="gap">{gapLabel(seg.from, seg.to, p.total)}</span>{/if}{/each}</pre>
      {/if}
    </div>
  {/each}
</div>

<style>
  p {
    margin: 0;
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
  .partials {
    border-top: 1px solid var(--border);
    padding-top: 12px;
  }
  .partial {
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 10px 12px;
    gap: 8px;
  }
  .partial-text {
    border-top: 1px dashed var(--border);
    padding-top: 8px;
  }
  .gap {
    color: var(--warn);
    font-weight: 700;
  }
</style>
