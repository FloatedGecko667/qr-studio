<script lang="ts">
  import { t } from '../lib/i18n/index.svelte';
  import type { Tab } from '../lib/launch';
  import { MODES, type Mode } from '../lib/settings';
  import SettingsMenu from './SettingsMenu.svelte';

  interface Props {
    mode: Mode;
    tab: Tab;
    tabs: Tab[];
    onMode: (mode: Mode) => void;
    onTab: (tab: Tab) => void;
    onBackup: () => void;
  }
  let { mode, tab, tabs, onMode, onTab, onBackup }: Props = $props();

  let ribbonHeight = $state(0);

  // Sticky columns and scroll-into-view offsets need the fixed ribbon's height.
  $effect(() => {
    document.documentElement.style.setProperty('--ribbon-h', `${ribbonHeight}px`);
  });
</script>

<div class="ribbon" bind:clientHeight={ribbonHeight}>
  <header>
    <div class="brand">
      <svg viewBox="0 0 7 7" aria-hidden="true" class="logo"><path d="M0 0h3v3H0zM4 0h3v3H4zM0 4h3v3H0zM4 4h1v1H4zM6 4h1v1H6zM5 5h1v1H5zM4 6h1v1H4zM6 6h1v1H6z" fill="currentColor" /></svg>
      <div class="titles">
        <h1>{t('app.title')}</h1>
        <p class="muted tagline">{t('app.tagline')}</p>
      </div>
    </div>

    <div class="modes" role="group" aria-label={t('mode.label')}>
      {#each MODES as m (m)}
        <button type="button" aria-pressed={mode === m} onclick={() => onMode(m)}>
          {#if m === 'qr'}
            <svg viewBox="0 0 7 7" aria-hidden="true"><path d="M0 0h3v3H0zM4 0h3v3H4zM0 4h3v3H0zM5 5h2v2H5z" fill="currentColor" /></svg>
          {:else if m === 'barcode'}
            <svg viewBox="0 0 9 7" aria-hidden="true"><path d="M0 0h1v7H0zM2 0h.5v7H2zM3.5 0h1.5v7H3.5zM6 0h.5v7H6zM7.5 0h1.5v7H7.5z" fill="currentColor" /></svg>
          {:else}
            <svg viewBox="0 0 7 7" aria-hidden="true"><path d="M0 0h1v7H0zM0 6h7v1H0zM2 0h1v1H2zM4 0h1v1H4zM6 0h1v1H6zM6 2h1v1H6zM6 4h1v1H6zM2 2h2v2H2zM4 4h1v1H4z" fill="currentColor" /></svg>
          {/if}
          <span>{t(`mode.${m}`)}</span>
        </button>
      {/each}
    </div>

    <SettingsMenu {onBackup} />
  </header>

  <nav aria-label={t(`mode.${mode}`)}>
    <div class="tabs">
      {#each tabs as id (id)}
        <button type="button" aria-current={tab === id ? 'page' : undefined} class={{ active: tab === id }} onclick={() => onTab(id)}>
          {t(`tab.${id}`)}
        </button>
      {/each}
    </div>
  </nav>
</div>

<style>
  /* The ribbon (title, controls and tabs) stays at the top while the page scrolls. */
  .ribbon {
    position: sticky;
    top: 0;
    z-index: 20;
    background: var(--bg);
    border-bottom: 1px solid var(--border);
    padding-top: env(safe-area-inset-top);
  }
  header {
    display: flex;
    align-items: center;
    gap: 8px 16px;
    padding: 8px max(16px, env(safe-area-inset-left)) 4px;
    max-width: var(--page-w);
    margin: 0 auto;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    flex: none;
  }
  .brand p {
    margin: 0;
  }
  .logo {
    width: 30px;
    height: 30px;
    color: var(--accent);
  }
  h1 {
    font-size: 19px;
  }
  .modes {
    display: inline-flex;
    flex: none;
    padding: 3px;
    gap: 2px;
    border-radius: 10px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    margin-left: auto;
  }
  .modes button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 0;
    border-radius: 7px;
    background: none;
    padding: 5px 12px;
    min-height: 32px;
    cursor: pointer;
    color: var(--text-2);
    white-space: nowrap;
  }
  .modes svg {
    width: 14px;
    height: 14px;
    flex: none;
  }
  .modes button[aria-pressed='true'] {
    background: var(--accent);
    color: var(--accent-text);
    font-weight: 700;
  }
  nav {
    max-width: var(--page-w);
    margin: 0 auto;
    padding: 0 16px;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .tabs {
    display: flex;
    gap: 2px;
  }
  .tabs button {
    border: 0;
    background: none;
    padding: 10px 12px 8px;
    cursor: pointer;
    color: var(--text-2);
    border-bottom: 2px solid transparent;
    white-space: nowrap;
  }
  .tabs button.active {
    color: var(--text);
    font-weight: 700;
    border-bottom-color: var(--accent);
  }
  @media (pointer: coarse) {
    .modes button {
      min-height: 40px;
    }
    .tabs button {
      min-height: 44px;
    }
  }
  @media (max-width: 760px) {
    .tagline {
      display: none;
    }
  }
  /* Phones: two compact rows (logo, mode tabs and settings; then the tabs). */
  @media (max-width: 600px) {
    header {
      gap: 8px;
      padding: 8px 12px 2px;
    }
    .titles {
      display: none;
    }
    .logo {
      width: 26px;
      height: 26px;
    }
    .modes {
      flex: 1;
      min-width: 0;
      margin-left: 0;
    }
    .modes button {
      flex: 1 1 auto;
      justify-content: center;
      min-width: 0;
      padding: 4px 6px;
      font-size: 13px;
    }
    .modes button span {
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .modes svg {
      display: none;
    }
    nav {
      padding: 0 12px;
    }
    .tabs button {
      flex: 1;
      padding: 10px 6px 8px;
      font-size: 13px;
    }
    .tabs {
      width: 100%;
    }
  }
</style>
