<script lang="ts">
  import { t } from '../lib/i18n/index.svelte';
  import type { DialogName } from './Dialogs.svelte';

  let { onOpen }: { onOpen: (dialog: DialogName) => void } = $props();

  /** Feedback goes to GitHub Issues; nothing is sent from the app itself. */
  const FEEDBACK_URL = 'https://github.com/FloatedGecko667/qr-studio/issues/new';
</script>

<footer>
  <p>{t('app.privacy')}</p>
  <p>{t('app.trademark')}</p>
  <div class="footer-links">
    <button type="button" class="link" onclick={() => onOpen('help')}>{t('help.open')}</button>
    <button type="button" class="link" onclick={() => onOpen('shortcuts')}>{t('shortcuts.open')}</button>
    <a class="link" href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer">{t('app.feedback')}</a>
    <button type="button" class="link" onclick={() => onOpen('licenses')}>{t('app.licenses')}</button>
  </div>
</footer>

<style>
  .footer-links {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0 16px;
  }
  /* 24px tall targets: long translations wrap onto several lines (WCAG 2.5.8). */
  .footer-links .link {
    display: inline-flex;
    align-items: center;
    min-height: 24px;
  }
  a.link {
    font-size: 12px;
    color: var(--accent);
  }
  footer {
    max-width: var(--page-w);
    margin: 0 auto;
    padding: 16px 16px 32px;
    color: var(--text-2);
    font-size: 12px;
    display: grid;
    gap: 4px;
  }
  footer p {
    margin: 0;
  }
  .link {
    justify-self: start;
    border: 0;
    background: none;
    padding: 0;
    color: var(--accent);
    text-decoration: underline;
    cursor: pointer;
    font-size: 12px;
  }
</style>
