<script lang="ts">
  import { t } from '../lib/i18n/index.svelte';
  import { loadJson, saveJson } from '../lib/storage/local';

  // Phones show this on the first visit only, to leave the room to the form.
  const SEEN_KEY = 'qr-studio:trust-seen';
  const seen = loadJson<boolean>(SEEN_KEY) === true;
  if (!seen) saveJson(SEEN_KEY, true);
</script>

<p class={{ seen }}>
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path fill="currentColor" d="M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5zm-1.2 14.2-3.5-3.5 1.4-1.4 2.1 2.1 4.9-4.9 1.4 1.4z" />
  </svg>
  {t('app.trust')}
</p>

<style>
  p {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0 0 10px;
    font-size: 12px;
    font-weight: 600;
    color: var(--ok);
  }
  svg {
    flex: none;
    width: 16px;
    height: 16px;
  }
  @media (max-width: 600px) {
    .seen {
      display: none;
    }
  }
</style>
