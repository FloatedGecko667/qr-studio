<script lang="ts">
  import { app } from '../lib/app.svelte';
  import { t } from '../lib/i18n/index.svelte';
  import type { View } from '../lib/settings';
  import { undoTargets } from '../lib/undoTargets.svelte';

  let { mac }: { mac: boolean } = $props();

  const simple = $derived(app.settings.view === 'simple');
  const undoTarget = $derived(undoTargets[app.settings.mode]);

  function setView(view: View) {
    app.settings.view = view;
    app.persist();
  }
</script>

<div class="view-bar">
  <div class="segmented" role="group" aria-label={t('view.label')}>
    <button type="button" aria-pressed={simple} onclick={() => setView('simple')}>{t('view.simple')}</button>
    <button type="button" aria-pressed={!simple} onclick={() => setView('detailed')}>{t('view.detailed')}</button>
  </div>
  <div class="undo" role="group" aria-label={t('undo.label')}>
    <button
      type="button"
      class="btn small icon"
      disabled={!undoTarget?.canUndo}
      onclick={() => undoTarget?.undo()}
      aria-label={t('undo.undo')}
      title={`${t('undo.undo')} (${mac ? '⌘Z' : 'Ctrl+Z'})`}
      aria-keyshortcuts={mac ? 'Meta+Z' : 'Control+Z'}
      ><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.5 8c-2.65 0-5.05 1-6.9 2.6L2 7v9h9l-3.62-3.62A7.95 7.95 0 0 1 12.5 10.5c3.54 0 6.55 2.31 7.6 5.5l2.37-.78A10.5 10.5 0 0 0 12.5 8z" /></svg></button
    >
    <button
      type="button"
      class="btn small icon"
      disabled={!undoTarget?.canRedo}
      onclick={() => undoTarget?.redo()}
      aria-label={t('undo.redo')}
      title={`${t('undo.redo')} (${mac ? '⇧⌘Z' : 'Ctrl+Y'})`}
      aria-keyshortcuts={mac ? 'Shift+Meta+Z' : 'Control+Y'}
      ><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M18.4 10.6A10.46 10.46 0 0 0 11.5 8c-4.65 0-8.58 3.03-9.96 7.22l2.36.78a8 8 0 0 1 7.6-5.5c1.95 0 3.73.72 5.12 1.88L13 16h9V7z" /></svg></button
    >
  </div>
  <p class="muted">{t(simple ? 'view.simpleHint' : 'view.detailedHint')}</p>
</div>

<style>
  .view-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    margin-bottom: 12px;
  }
  .view-bar p {
    margin: 0;
    font-size: 12px;
  }
  .undo {
    display: flex;
    gap: 4px;
  }
  .btn.icon {
    min-width: 32px;
    min-height: 32px;
    padding: 4px;
    justify-content: center;
  }
  @media (pointer: coarse) {
    .btn.icon {
      min-width: 44px;
      min-height: 44px;
    }
  }
  .btn.icon svg {
    width: 18px;
    height: 18px;
  }
</style>
