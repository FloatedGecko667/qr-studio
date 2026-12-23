<script lang="ts">
  import CapacityTable from './components/CapacityTable.svelte';
  import DistanceSize from './components/DistanceSize.svelte';
  import ContentForm from './components/ContentForm.svelte';
  import Dialogs, { type DialogName } from './components/Dialogs.svelte';
  import Footer from './components/Footer.svelte';
  import Preview from './components/Preview.svelte';
  import PreviewDock from './components/PreviewDock.svelte';
  import StyleOptions from './components/StyleOptions.svelte';
  import SymbolOptions from './components/SymbolOptions.svelte';
  import Ribbon from './components/Ribbon.svelte';
  import UpdatePrompt from './components/UpdatePrompt.svelte';
  import ViewBar from './components/ViewBar.svelte';
  import { app } from './lib/app.svelte';
  import { t } from './lib/i18n/index.svelte';
  import type { Mode } from './lib/settings';
  import { applyTheme } from './lib/theme';
  import { clearLaunchParams, launchTarget, TABS as ALL_TABS, type Tab } from './lib/launch';
  import { lazy } from './lib/ui/lazy';
  import { isMac, isTextEntry, shortcutAction, undoAction, type Shortcut } from './lib/ui/keys';
  import { undoTargets } from './lib/undoTargets.svelte';
  import { consumeLaunchedFiles } from './lib/launchFiles.svelte';
  import { stickySidebar } from './lib/ui/stickySidebar';
  import { keepAcrossUpdate } from './lib/updateDraft';

  const TABS: Record<Mode, Tab[]> = {
    qr: ['generate', 'batch', 'scan', 'history'],
    barcode: ['generate', 'batch', 'scan', 'history'],
    datamatrix: ['generate', 'batch', 'scan', 'history'],
  };
  // App shortcuts open a given screen (?mode=…&tab=…); the parameters are then removed.
  const launch = launchTarget(location.search);
  if (launch.mode && launch.mode !== app.settings.mode) {
    app.settings.mode = launch.mode;
    app.persist();
  }
  clearLaunchParams();
  // Images from the share target are read once, by the first scan tab that mounts.
  let pendingShare = launch.shared;
  const sharedOnce = () => {
    const s = pendingShare;
    pendingShare = undefined;
    return s;
  };
  let tab: Tab = $state(launch.tab ?? 'generate');
  keepAcrossUpdate(
    'screen',
    () => ({ tab }),
    (saved) => (tab = ALL_TABS.find((id) => id === saved.tab) ?? tab),
  );
  consumeLaunchedFiles(() => (tab = 'batch'));
  let dialogs: Record<DialogName, boolean> = $state({ licenses: false, backup: false, help: false, shortcuts: false });
  let previewEl: HTMLElement | undefined = $state();

  const mac = typeof navigator !== 'undefined' && isMac(navigator.platform);

  function onWindowKey(e: KeyboardEvent) {
    // A modal dialog owns the keyboard: nothing behind it may change.
    if (e.defaultPrevented || document.querySelector('dialog[open]')) return;
    const typing = isTextEntry(document.activeElement);
    const shortcut = shortcutAction(e, mac, typing);
    if (shortcut && runShortcut(shortcut)) {
      e.preventDefault();
      return;
    }
    const action = tab === 'generate' && !typing ? undoAction(e, mac) : null;
    if (action && undoTarget) {
      e.preventDefault();
      undoTarget[action]();
    }
  }

  /** Runs a shortcut; false when it does not apply here (the browser then handles the key). */
  function runShortcut(s: Shortcut): boolean {
    if (s.type === 'help') {
      dialogs.shortcuts = true;
      return true;
    }
    if (s.type === 'tab') {
      const next = tabs[s.index];
      if (next) tab = next;
      return !!next;
    }
    if (s.type === 'mode') {
      setMode(s.mode);
      return true;
    }
    // Save, copy and print press the preview's own button, so they behave exactly the same.
    const button = tab === 'generate' ? document.querySelector<HTMLButtonElement>(`[data-shortcut="${s.type}"]`) : null;
    if (!button || button.disabled) return false;
    button.click();
    return true;
  }
  const mode = $derived(app.settings.mode);
  const undoTarget = $derived(undoTargets[mode]);
  const tabs = $derived(TABS[mode]);

  $effect(() => applyTheme(app.settings.theme));
  $effect(() => {
    document.documentElement.lang = app.settings.locale;
  });

  // Screens other than the QR generator load on first use to keep the initial bundle small.
  const loadBarcodeUi = lazy(() => import('./components/barcode'));
  const loadBatch = lazy(() => import('./components/Batch.svelte'));
  const loadScanner = lazy(() => import('./components/Scanner.svelte'));
  const loadHistory = lazy(() => import('./components/History.svelte'));

  const simple = $derived(app.settings.view === 'simple');

  function setMode(next: Mode) {
    app.settings.mode = next;
    app.persist();
    if (!TABS[next].includes(tab)) tab = 'generate';
  }
</script>

<svelte:window onkeydown={onWindowKey} />

<Ribbon {mode} {tab} {tabs} onMode={setMode} onTab={(id) => (tab = id)} onBackup={() => (dialogs.backup = true)} />

<main class={{ docked: tab === 'generate' }}>
  <p class="trust">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5zm-1.2 14.2-3.5-3.5 1.4-1.4 2.1 2.1 4.9-4.9 1.4 1.4z" /></svg>
    {t('app.trust')}
  </p>
  {#if mode !== 'qr' && (tab === 'generate' || tab === 'batch')}
    {#await loadBarcodeUi()}
      <p class="muted loading">…</p>
    {:then ui}
      {const code = $derived(mode === 'datamatrix' ? ui.matrixCode : ui.barcode)}
      {#key mode}
        {#if tab === 'batch'}
          <div class="narrow"><ui.BarcodeBatch {code} /></div>
        {:else}
          <ViewBar {mac} />
          <div class={['layout', { 'with-capacity': !simple, simple }]}>
            <div class="col inputs">
              <ui.BarcodeForm {code} />
              {#if !simple}<ui.BarcodeStyle {code} />{/if}
            </div>
            <div class="preview-slot" {@attach stickySidebar} bind:this={previewEl}>
              <ui.BarcodePreview {code} />
            </div>
            {#if !simple}
              <div class="capacity-slot" {@attach stickySidebar}>
                {#if mode === 'datamatrix'}<ui.MatrixCapacity {code} />{:else}<ui.PrintWidth {code} />{/if}
              </div>
            {/if}
          </div>
        {/if}
      {/key}
    {:catch}
      <p class="msg error">{t('app.loadError')}</p>
    {/await}
  {:else if tab === 'generate'}
    <ViewBar {mac} />
    <div class={['layout', { 'with-capacity': !simple, simple }]}>
      <div class="col inputs">
        <ContentForm />
        {#if !simple}
          <SymbolOptions />
          <StyleOptions />
        {/if}
      </div>
      <div class="preview-slot" {@attach stickySidebar} bind:this={previewEl}>
        <Preview />
      </div>
      {#if !simple}
        <div class="capacity-slot col" {@attach stickySidebar}>
          <CapacityTable />
          <DistanceSize />
        </div>
      {/if}
    </div>
  {:else if tab === 'batch'}
    {#await loadBatch()}
      <p class="muted loading">…</p>
    {:then { default: Batch }}
      <div class="narrow"><Batch /></div>
    {:catch}
      <p class="msg error">{t('app.loadError')}</p>
    {/await}
  {:else if tab === 'scan'}
    {#await loadScanner()}
      <p class="muted loading">…</p>
    {:then { default: Scanner }}
      <div class="narrow stack"><Scanner shared={sharedOnce()} /></div>
    {:catch}
      <p class="msg error">{t('app.loadError')}</p>
    {/await}
  {:else}
    {#await loadHistory()}
      <p class="muted loading">…</p>
    {:then { default: History }}
      {#key mode}
        <div class="narrow"><History
          {mode}
          onRestore={(m) => {
            setMode(m);
            tab = 'generate';
          }} /></div>
      {/key}
    {:catch}
      <p class="msg error">{t('app.loadError')}</p>
    {/await}
  {/if}
</main>

<Footer onOpen={(name) => (dialogs[name] = true)} />

{#if tab === 'generate'}<PreviewDock anchor={previewEl} />{/if}

<Dialogs bind:open={dialogs} {mac} />
<UpdatePrompt />

<style>
  main {
    max-width: var(--page-w);
    margin: 0 auto;
    padding: 16px;
  }
  /* Generate tab, shared by all three modes. One page scroll moves everything: the preview
     (and on wide screens the capacity table) follows in its own column via stickySidebar,
     never with a scrollbar of its own. Columns: tablet/desktop inputs | preview, with the
     capacity table under the inputs; wide screens get a third column for it. */
  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    grid-template-areas: 'inputs preview';
    gap: 16px;
    align-items: start;
  }
  .layout.with-capacity {
    grid-template-rows: auto 1fr;
    grid-template-areas:
      'inputs preview'
      'capacity preview';
  }
  .col {
    display: grid;
    gap: 16px;
    min-width: 0;
  }
  .inputs {
    grid-area: inputs;
  }
  .preview-slot {
    grid-area: preview;
    position: sticky;
    min-width: 0;
  }
  .capacity-slot {
    grid-area: capacity;
    min-width: 0;
  }
    @media (min-width: 1440px) {
    .layout.with-capacity {
      grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr) minmax(0, 0.9fr);
      grid-template-rows: auto;
      grid-template-areas: 'inputs preview capacity';
    }
    .capacity-slot {
      position: sticky;
    }
  }
  .trust {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0 0 10px;
    font-size: 12px;
    font-weight: 600;
    color: var(--ok);
  }
  .trust svg {
    flex: none;
    width: 16px;
    height: 16px;
  }
  /* Simple view: two columns, no capacity table; narrower so the code stays large and close. */
  .layout.simple {
    max-width: 1080px;
    margin-inline: auto;
  }
  .loading {
    text-align: center;
  }
  .narrow {
    max-width: 760px;
    margin: 0 auto;
  }
  /* Phones and portrait tablets: one column with the preview first. It scrolls with the page;
     PreviewDock shows a compact copy under the ribbon once it has scrolled away. */
  @media (max-width: 860px) {
    .layout,
    .layout.with-capacity {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: auto;
      grid-template-areas: 'preview' 'inputs' 'capacity';
    }
    .preview-slot {
      position: static;
    }
  }
  /* Phones: the fields come first so typing is possible without scrolling. PreviewDock keeps a
     compact copy of the code in the space reserved above them. */
  @media (max-width: 600px) {
    main.docked {
      padding-top: 80px;
    }
    .layout,
    .layout.with-capacity {
      grid-template-areas: 'inputs' 'preview' 'capacity';
    }
  }
</style>
