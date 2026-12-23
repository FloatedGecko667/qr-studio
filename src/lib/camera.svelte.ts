// Camera selection and the controls offered by the current track (torch and zoom are mostly
// Android Chrome).

import { t } from './i18n/index.svelte';
import { scanLog } from './scanLogState.svelte';

type TrackCaps = MediaTrackCapabilities & { torch?: boolean; zoom?: { min: number; max: number; step?: number } };
type TrackSettings = MediaTrackSettings & { torch?: boolean; zoom?: number };

export class Camera {
  caps = $state<{ torch: boolean; zoom: { min: number; max: number; step: number } | null }>({ torch: false, zoom: null });
  torchOn = $state(false);
  zoom = $state(1);
  devices = $state<{ id: string; label: string }[]>([]);
  deviceId = $state('');

  /** Picks up what the track of a newly opened stream can do. */
  read(track: MediaStreamTrack): void {
    const c = (track.getCapabilities?.() ?? {}) as TrackCaps;
    const z = c.zoom && Number.isFinite(c.zoom.min) && Number.isFinite(c.zoom.max) && c.zoom.max > c.zoom.min ? c.zoom : null;
    this.caps = { torch: c.torch === true, zoom: z ? { min: z.min, max: z.max, step: z.step || 0.1 } : null };
    const settings = (track.getSettings?.() ?? {}) as TrackSettings;
    this.torchOn = settings.torch === true;
    this.zoom = typeof settings.zoom === 'number' ? settings.zoom : (z?.min ?? 1);
    this.deviceId = settings.deviceId ?? '';
  }

  async list(): Promise<void> {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      this.devices = devices
        .filter((d) => d.kind === 'videoinput' && d.deviceId)
        .map((d, i) => ({ id: d.deviceId, label: d.label || t('scan.cameraN', { n: i + 1 }) }));
    } catch {
      this.devices = [];
    }
  }

  /** False when the camera refused. */
  async setTorch(track: MediaStreamTrack, on: boolean): Promise<boolean> {
    try {
      await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
      this.torchOn = on;
      return true;
    } catch {
      return false;
    }
  }

  async setZoom(track: MediaStreamTrack | undefined, value: number): Promise<void> {
    this.zoom = value;
    try {
      await track?.applyConstraints({ advanced: [{ zoom: value } as MediaTrackConstraintSet] });
    } catch {
      // The slider stays where it is; the camera keeps its last zoom.
    }
  }

  /** The stream was closed. */
  reset(): void {
    this.torchOn = false;
    this.caps = { torch: false, zoom: null };
  }
}

/** Opens the chosen camera, or the rear one; a stale saved choice falls back to the default. */
export async function openCameraStream(): Promise<MediaStream> {
  const saved = scanLog.prefs.deviceId;
  if (saved) {
    try {
      return await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: saved } }, audio: false });
    } catch (e) {
      if ((e as Error).name === 'NotAllowedError') throw e;
      scanLog.setPrefs({ deviceId: '' });
    }
  }
  return navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
}
