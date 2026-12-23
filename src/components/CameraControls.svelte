<script lang="ts">
  import type { Camera } from '../lib/camera.svelte';
  import { t } from '../lib/i18n/index.svelte';

  interface Props {
    camera: Camera;
    onSwitch: (deviceId: string) => void;
    onTorch: (on: boolean) => void;
    onZoom: (value: number) => void;
  }
  let { camera, onSwitch, onTorch, onZoom }: Props = $props();
</script>

{#if camera.caps.torch || camera.caps.zoom || camera.devices.length > 1}
  <div class="row camera-controls">
    {#if camera.devices.length > 1}
      <label class="field inline">
        <span>{t('scan.cameraSelect')}</span>
        <select value={camera.deviceId} onchange={(e) => onSwitch(e.currentTarget.value)}>
          {#each camera.devices as c (c.id)}<option value={c.id}>{c.label}</option>{/each}
        </select>
      </label>
    {/if}
    {#if camera.caps.torch}
      <button type="button" class="btn small" aria-pressed={camera.torchOn} onclick={() => onTorch(!camera.torchOn)}>
        {camera.torchOn ? t('scan.torchOff') : t('scan.torchOn')}
      </button>
    {/if}
    {#if camera.caps.zoom}
      <label class="field inline zoom">
        <span>{t('scan.zoom')}</span>
        <input
          type="range"
          min={camera.caps.zoom.min}
          max={camera.caps.zoom.max}
          step={camera.caps.zoom.step}
          value={camera.zoom}
          oninput={(e) => onZoom(Number(e.currentTarget.value))} />
        <output>{camera.zoom.toFixed(1)}×</output>
      </label>
    {/if}
  </div>
{/if}

<style>
  .camera-controls {
    align-items: end;
  }
  .inline {
    flex-direction: row;
    align-items: center;
    gap: 8px;
  }
  .zoom input {
    width: 140px;
  }
</style>
