<script lang="ts">
  import { app } from '../lib/app.svelte';
  import { loadLocale, t } from '../lib/i18n/index.svelte';
  import { LOCALES, LOCALE_NAMES, type Locale, type Theme } from '../lib/settings';

  let { onBackup }: { onBackup: () => void } = $props();

  let settingsOpen = $state(false);
  let settingsEl: HTMLDetailsElement | undefined = $state();

  // Close the settings menu on an outside click or Escape.
  function onWindowPointer(e: PointerEvent) {
    if (settingsOpen && settingsEl && !settingsEl.contains(e.target as Node)) settingsOpen = false;
  }

  function onWindowKey(e: KeyboardEvent) {
    if (!settingsOpen || e.key !== 'Escape') return;
    settingsOpen = false;
    settingsEl?.querySelector('summary')?.focus();
  }

  function setTheme(theme: Theme) {
    app.settings.theme = theme;
    app.persist();
  }

  function setLocale(locale: Locale) {
    // Saved at once; the text switches when the dictionary has arrived (the old one shows until then).
    app.settings.locale = locale;
    app.persist();
    void loadLocale(locale);
  }
</script>

<svelte:window onpointerdown={onWindowPointer} onkeydown={onWindowKey} />

<details class="settings" bind:open={settingsOpen} bind:this={settingsEl}>
  <summary aria-label={t('settings.label')} title={t('settings.label')}>
    <svg viewBox="0 0 24 24" aria-hidden="true"
      ><path
        fill="currentColor"
        d="M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3h-4l-.4 2.9a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.6 7.6 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1L11 21h4l.4-2.9a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" /></svg
    >
  </summary>
  <div class="menu stack">
    <label class="field">
      <span>{t('theme.label')}</span>
      <select value={app.settings.theme} onchange={(e) => setTheme(e.currentTarget.value as Theme)}>
        <option value="system">{t('theme.system')}</option>
        <option value="light">{t('theme.light')}</option>
        <option value="dark">{t('theme.dark')}</option>
      </select>
    </label>
    <label class="field">
      <span>{t('locale.label')}</span>
      <select value={app.settings.locale} onchange={(e) => setLocale(e.currentTarget.value as Locale)}>
        {#each LOCALES as l (l)}
          <option value={l} lang={l}>{LOCALE_NAMES[l]}</option>
        {/each}
      </select>
    </label>
    <button type="button" class="btn small" onclick={() => (onBackup(), (settingsOpen = false))}>{t('backup.open')}</button>
  </div>
</details>

<style>
  .settings {
    position: relative;
    flex: none;
  }
  .settings summary {
    list-style: none;
    display: grid;
    place-items: center;
    width: 38px;
    height: 38px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text-2);
    cursor: pointer;
  }
  .settings summary::-webkit-details-marker {
    display: none;
  }
  .settings summary svg {
    width: 20px;
    height: 20px;
  }
  .settings[open] summary {
    color: var(--accent);
    border-color: var(--accent);
  }
  .menu {
    position: absolute;
    right: 0;
    top: calc(100% + 6px);
    width: 220px;
    padding: 12px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 10px;
    box-shadow: 0 8px 24px rgb(0 0 0 / 18%);
    z-index: 1;
  }
</style>
