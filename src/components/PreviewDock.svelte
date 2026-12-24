<script lang="ts">
  import { t } from '../lib/i18n/index.svelte';
  import { codeSurface } from '../lib/ui/codeSurface';

  /** The preview card to mirror: its first `.symbol`, and its `.status` or, in the simple view, the scan check. */
  let { anchor }: { anchor: HTMLElement | undefined } = $props();

  // The dock only exists in the single-column layout, where the preview can be off screen.
  const SINGLE_COLUMN = '(max-width: 860px)';
  // Phones put the fields first (see App.svelte), so the preview may also be below the fold.
  const PHONE = '(max-width: 600px)';

  let hidden = $state(false);
  let below = $state(false);
  let narrow = $state(false);
  let thumb = $state('');
  let status = $state('');
  let count = $state(0);
  let canSave = $state(false);

  /** The preview's own save button; the dock presses it so both behave the same. */
  const saveButton = () => anchor?.querySelector<HTMLButtonElement>('[data-shortcut="save"]');

  $effect(() => {
    const mq = window.matchMedia(SINGLE_COLUMN);
    narrow = mq.matches;
    const onChange = () => (narrow = mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  });

  $effect(() => {
    const el = anchor;
    if (!el || !narrow) return;
    const canvas = el.querySelector('.canvas') ?? el;
    const ribbon = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ribbon-h')) || 0;
    // Show the dock once the symbol has scrolled up under the ribbon. On phones also while it is
    // still mostly below the fold.
    const phone = window.matchMedia(PHONE).matches;
    const io = new IntersectionObserver(
      ([e]) => {
        below = e.boundingClientRect.top >= ribbon;
        hidden = below ? phone && e.intersectionRatio < 0.6 : !e.isIntersecting;
      },
      { rootMargin: `-${Math.round(ribbon)}px 0px 0px 0px`, threshold: [0, 0.6] },
    );
    io.observe(canvas);
    return () => io.disconnect();
  });

  $effect(() => {
    const el = anchor;
    if (!el || !narrow) return;
    // Mirror the rendered SVG (generated and escaped by the preview) and its status line.
    const copy = () => {
      const symbols = el.querySelectorAll('.symbol');
      count = symbols.length;
      const svg = symbols[0]?.querySelector('svg')?.cloneNode(true) as SVGSVGElement | undefined;
      // The preview hides its SVG under the painted canvas; the copy must not inherit that.
      svg?.style.removeProperty('visibility');
      thumb = svg?.outerHTML ?? '';
      status = (el.querySelector('.status, [role="alert"], .auto')?.textContent ?? '').trim();
      canSave = saveButton()?.disabled === false;
    };
    copy();
    const mo = new MutationObserver(copy);
    mo.observe(el, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['disabled'] });
    return () => mo.disconnect();
  });

  function reveal() {
    anchor?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
</script>

{#if narrow && hidden}
  <div class="dock">
    <button type="button" class="reveal" onclick={reveal}>
      <span class="thumb code-surface" {@attach codeSurface} aria-hidden="true">
        {#if thumb}{@html thumb}{/if}
      </span>
      <span class="text">
        <span class="title">
          {t('section.preview')}{#if count > 1}&nbsp;×{count}{/if}
        </span>
        <span class="status">{status}</span>
      </span>
      <span class="sr-only">{t('dock.show')}</span>
      <svg class={['up', { flip: below }]} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 6l-7 7 1.4 1.4L12 8.8l5.6 5.6L19 13z" fill="currentColor" />
      </svg>
    </button>
    <button type="button" class="btn primary" disabled={!canSave} onclick={() => saveButton()?.click()}>{t('output.download')}</button>
  </div>
{/if}

<style>
  .dock {
    position: fixed;
    top: var(--ribbon-h, 0px);
    left: 0;
    right: 0;
    z-index: 15;
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 6px max(12px, env(safe-area-inset-left));
    border: 0;
    border-bottom: 1px solid var(--border);
    background: color-mix(in srgb, var(--surface) 94%, transparent);
    backdrop-filter: blur(8px);
    box-shadow: 0 4px 12px rgb(0 0 0 / 10%);
  }
  .reveal {
    display: flex;
    align-items: center;
    gap: 10px;
    flex: 1;
    min-width: 0;
    padding: 0;
    border: 0;
    background: none;
    text-align: left;
    cursor: pointer;
  }
  .dock .btn {
    flex: none;
    min-height: 44px;
  }
  .thumb {
    flex: none;
    display: grid;
    place-items: center;
    min-width: 56px;
    max-width: 34vw;
    height: 56px;
    padding: 2px;
    border-radius: 6px;
    background: repeating-conic-gradient(var(--surface-2) 0% 25%, var(--surface) 0% 50%) 50% / 8px 8px;
    line-height: 0;
  }
  /* Height-driven so wide barcodes keep their aspect ratio (their SVG does not preserve it). */
  .thumb :global(svg) {
    height: 100%;
    width: auto;
    max-width: 100%;
  }
  .text {
    display: grid;
    min-width: 0;
    flex: 1;
  }
  .title {
    font-weight: 700;
    font-size: 13px;
  }
  .status {
    font-size: 12px;
    color: var(--text-2);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* Landscape phones: keep the dock short so the form keeps most of the height. */
  @media (max-height: 500px) {
    .thumb {
      height: 40px;
      min-width: 40px;
    }
  }
  .up {
    flex: none;
    width: 22px;
    height: 22px;
    color: var(--text-2);
  }
  .up.flip {
    transform: rotate(180deg);
  }
</style>
