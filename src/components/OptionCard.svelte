<script lang="ts">
  import type { Snippet } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { app } from '../lib/app.svelte';
  import type { CardId } from '../lib/settings';

  /** A settings card. Phones fold it to its heading; which cards are open is remembered. */
  let { id, title, children }: { id: CardId; title: string; children: Snippet } = $props();

  const phone = new MediaQuery('max-width: 600px');
  const expanded = $derived(app.settings.openCards.includes(id));

  function toggle() {
    const open = app.settings.openCards;
    app.settings.openCards = expanded ? open.filter((x) => x !== id) : [...open, id];
    app.persist();
  }
</script>

<section class="card stack" aria-labelledby={`${id}-heading`}>
  {#if phone.current}
    <h2 id={`${id}-heading`}>
      <button type="button" aria-expanded={expanded} onclick={toggle}>
        {title}
        <svg class={{ open: expanded }} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 15.4l-6-6L7.4 8l4.6 4.6L16.6 8 18 9.4z" fill="currentColor" />
        </svg>
      </button>
    </h2>
  {:else}
    <h2 id={`${id}-heading`}>{title}</h2>
  {/if}
  {#if !phone.current || expanded}{@render children()}{/if}
</section>

<style>
  /* The button covers the card's padding, so the whole heading row is the target. */
  button {
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: calc(100% + 32px);
    min-height: 52px;
    margin: -16px -16px -12px;
    padding: 8px 16px;
    border: 0;
    border-radius: var(--radius);
    background: none;
    font-weight: inherit;
    text-align: left;
    cursor: pointer;
  }
  svg {
    flex: none;
    width: 22px;
    height: 22px;
    color: var(--text-2);
  }
  svg.open {
    transform: rotate(180deg);
  }
</style>
