<script lang="ts" module>
  export type DialogName = 'licenses' | 'backup' | 'help' | 'shortcuts';
</script>

<script lang="ts">
  import { lazy } from '../lib/ui/lazy';
  import Licenses from './Licenses.svelte';

  /** `open` is the parent's state object: closing a dialog writes back into it. */
  let { open = $bindable(), mac }: { open: Record<DialogName, boolean>; mac: boolean } = $props();

  const loadBackup = lazy(() => import('./Backup.svelte'));
  const loadHelp = lazy(() => import('./Help.svelte'));
  const loadShortcuts = lazy(() => import('./Shortcuts.svelte'));
</script>

<Licenses bind:open={open.licenses} />
{#if open.shortcuts}
  {#await loadShortcuts() then { default: Shortcuts }}<Shortcuts bind:open={open.shortcuts} {mac} />{/await}
{/if}
{#if open.help}
  {#await loadHelp() then { default: Help }}<Help bind:open={open.help} />{/await}
{/if}
{#if open.backup}
  {#await loadBackup() then { default: Backup }}<Backup bind:open={open.backup} />{/await}
{/if}
