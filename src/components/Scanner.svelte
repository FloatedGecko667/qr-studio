<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { Camera, openCameraStream } from '../lib/camera.svelte';
  import { copyText } from '../lib/export/download';
  import { t } from '../lib/i18n/index.svelte';
  import { missing, partialView, received, SequenceCollector, type PartialSequence, type ScanOutcome } from '../lib/scan';
  import { deletePartial, listPartials, savePartial } from '../lib/storage/scanStore';
  import { scanLog } from '../lib/scanLogState.svelte';
  import { gapLabel, positions } from '../lib/scanText';
  import { fileDrop, onPastedFiles, takeSharedImages } from '../lib/ui/imageInput';
  import CameraControls from './CameraControls.svelte';
  import PartGrid from './PartGrid.svelte';
  import PartialList from './PartialList.svelte';
  import ScanLog from './ScanLog.svelte';
  import ScanResult from './ScanResult.svelte';
  import TagReader from './TagReader.svelte';

  /** Set when the app was opened by sharing images to it (see public/share-target-sw.js). */
  let { shared }: { shared?: 'files' | 'error' } = $props();

  const MAX_EDGE = 1280;
  const INTERVAL_MS = 250;

  let video: HTMLVideoElement | undefined = $state();
  let stream: MediaStream | null = $state(null);
  let error = $state('');
  let result = $state<ScanOutcome | null>(null);
  /** Incomplete structured-append sequences (also restored from earlier sessions). */
  let partials: PartialSequence[] = $state.raw([]);
  /** The symbol read most recently, for the live "k of n" display. */
  let lastRead: { key: string; index: number; total: number; at: number } | null = $state(null);
  let viewKey: string | null = $state(null);
  let notice = $state('');
  let busy = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const camera = new Camera();
  const collector = new SequenceCollector();
  const canvas = document.createElement('canvas');

  const live = $derived(lastRead ? partials.find((p) => p.key === lastRead!.key) : undefined);

  // Scans wait for this so a fast first read cannot overwrite a saved sequence before it loads.
  let loaded: Promise<void> = Promise.resolve();
  onMount(() => {
    loaded = listPartials().then((saved) => {
      collector.load(saved);
      partials = collector.list();
    });
  });

  function frameData(source: CanvasImageSource, w: number, h: number): ImageData {
    const scale = Math.min(1, MAX_EDGE / Math.max(w, h));
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  }

  /**
   * Reads the symbols in the image and logs each complete payload. Returns true once one is
   * found; with `all`, keeps going so every code in the image is logged.
   */
  async function process(image: ImageData, tryHarder: boolean, all: boolean): Promise<boolean> {
    let found = false;
    await loaded;
    const { readSymbols, SCAN_FORMATS } = await import('../lib/verify');
    const read = await readSymbols(image, 16, tryHarder, SCAN_FORMATS);
    // QR symbols first, so a barcode on the same package does not cut a structured-append read short.
    const isQr = (f: string) => /QR/i.test(f);
    const symbols = [...read].sort((a, b) => Number(isQr(b.format)) - Number(isQr(a.format)));
    for (const s of symbols) {
      const { outcome, key, changed, conflict } = collector.add(s);
      if (key) {
        if (changed || lastRead?.key !== key || lastRead.index !== s.sequenceIndex) {
          lastRead = { key, index: s.sequenceIndex, total: s.sequenceSize, at: Date.now() };
        }
        if (conflict) notice = t('scan.conflict');
        // Save every new part at once so an interrupted camera loses nothing.
        if (changed) {
          const partial = collector.get(key);
          if (partial) void savePartial(partial);
          else void deletePartial(key);
        }
      }
      if (changed) partials = collector.list();
      if (outcome) {
        // A code held in front of the camera is read on every frame; the log ignores such repeats.
        if (scanLog.record(outcome) !== 'repeat' || !result) result = outcome;
        if (viewKey === key) viewKey = null;
        found = true;
        if (!all) return true;
      }
    }
    return found;
  }

  async function tick() {
    timer = null;
    if (!stream || !video || busy) return;
    if (video.readyState >= 2 && video.videoWidth > 0) {
      busy = true;
      try {
        const continuous = scanLog.prefs.continuous;
        if ((await process(frameData(video, video.videoWidth, video.videoHeight), false, continuous)) && !continuous) {
          stop();
          return;
        }
      } catch {
        error = t('scan.decodeError');
      } finally {
        busy = false;
      }
    }
    timer = setTimeout(tick, INTERVAL_MS);
  }

  function attach(next: MediaStream) {
    stream = next;
    // The OS or another app can take the camera away; the parts read so far are already saved.
    for (const track of next.getVideoTracks()) {
      track.addEventListener('ended', () => {
        if (stream !== next) return;
        stop();
        notice = t(partials.length ? 'scan.interruptedSaved' : 'scan.interrupted');
      });
    }
    const track = next.getVideoTracks()[0];
    if (track) camera.read(track);
    video!.srcObject = next;
  }

  async function start() {
    scanLog.unlockAudio();
    error = '';
    notice = '';
    result = null;
    lastRead = null;
    if (!navigator.mediaDevices?.getUserMedia) {
      error = t('scan.noCamera');
      return;
    }
    let next: MediaStream;
    try {
      next = await openCameraStream();
    } catch {
      error = t('scan.permission');
      return;
    }
    attach(next);
    // Device labels are only available once permission has been granted.
    void camera.list();
    await video!.play().catch(() => undefined);
    timer = setTimeout(tick, INTERVAL_MS);
  }

  async function switchCamera(id: string) {
    if (!stream || id === camera.deviceId) return;
    scanLog.setPrefs({ deviceId: id });
    for (const track of stream.getTracks()) track.stop();
    try {
      attach(await openCameraStream());
      await video!.play().catch(() => undefined);
    } catch {
      stop();
      error = t('scan.permission');
    }
  }

  async function setTorch(on: boolean) {
    const track = stream?.getVideoTracks()[0];
    if (track && !(await camera.setTorch(track, on))) notice = t('scan.torchFailed');
  }

  const setZoom = (value: number) => void camera.setZoom(stream?.getVideoTracks()[0], value);

  function stop() {
    if (timer) clearTimeout(timer);
    timer = null;
    for (const track of stream?.getTracks() ?? []) track.stop();
    stream = null;
    camera.reset();
    if (video) video.srcObject = null;
  }

  /** Larger images are refused before decoding (a phone photo is a few MB). */
  const MAX_IMAGE_BYTES = 30 * 1024 * 1024;

  /** Reads every code in the given images (file picker, paste or drop); the last one is shown. */
  async function scanFiles(files: File[]) {
    const images = files.filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    error = '';
    notice = '';
    result = null;
    if (!images.length) {
      error = t('scan.notImage');
      return;
    }
    let found = false;
    for (const file of images) {
      if (file.size > MAX_IMAGE_BYTES) {
        error = t('scan.tooLarge', { mb: MAX_IMAGE_BYTES / 1024 / 1024 });
        continue;
      }
      let bitmap: ImageBitmap;
      try {
        bitmap = await createImageBitmap(file);
      } catch {
        error = t('scan.imageError');
        continue;
      }
      if (await process(frameData(bitmap, bitmap.width, bitmap.height), true, true)) found = true;
      bitmap.close();
    }
    if (found) error = '';
    else if (!error && !partials.length) error = t('scan.notFound');
  }

  function onFile(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const files = [...(input.files ?? [])];
    input.value = '';
    void scanFiles(files);
  }

  async function readShared() {
    if (shared === 'error') {
      error = t('scan.sharedNone');
      return;
    }
    const files = await takeSharedImages();
    if (!files) return;
    if (files.length) await scanFiles(files);
    else error = t('scan.sharedNone');
  }

  onMount(() => {
    if (shared) void readShared();
  });

  // Pasting an image anywhere on the scan tab reads it.
  onMount(() => onPastedFiles((files) => void scanFiles(files)));

  let dragging = $state(false);

  async function copyPartial(p: PartialSequence) {
    const v = partialView(p);
    const text = v.segments.map((seg) => (seg.kind === 'text' ? seg.text : gapLabel(seg.from, seg.to, p.total))).join('');
    try {
      await copyText(text);
      notice = t('output.copied');
    } catch {
      error = t('output.copyFailed');
    }
  }

  async function discard(p: PartialSequence) {
    if (!confirm(t('scan.discardConfirm'))) return;
    collector.remove(p.key);
    await deletePartial(p.key);
    partials = collector.list();
    if (viewKey === p.key) viewKey = null;
    if (lastRead?.key === p.key) lastRead = null;
  }

  onDestroy(stop);
</script>

<section
  class={['card stack drop', { dragging }]}
  aria-labelledby="scan-heading"
  {@attach fileDrop({ onDragging: (d) => (dragging = d), onFiles: (files) => void scanFiles(files) })}>
  <h2 id="scan-heading">{t('scan.title')}</h2>
  <div class="row">
    {#if stream}
      <button type="button" class="btn" onclick={stop}>{t('scan.stop')}</button>
    {:else}
      <button type="button" class="btn primary" onclick={start}>{t('scan.start')}</button>
    {/if}
    <label class="btn">
      {t('scan.file')}
      <input type="file" accept="image/*" multiple class="sr-only" onchange={onFile} />
    </label>
  </div>
  <div class="row">
    <label class="check">
      <input type="checkbox" checked={scanLog.prefs.continuous} onchange={(e) => scanLog.setPrefs({ continuous: e.currentTarget.checked })} />
      {t('scanLog.continuous')}
    </label>
    <label class="check">
      <input type="checkbox" checked={scanLog.prefs.beep} onchange={(e) => {
          scanLog.setPrefs({ beep: e.currentTarget.checked });
          scanLog.unlockAudio();
        }} />
      {t('scanLog.beep')}
    </label>
  </div>
  {#if scanLog.prefs.continuous}<p class="muted">{t('scanLog.continuousHint')}</p>{/if}
  <p class="muted">{t('scan.hint')}</p>
  <p class="muted paste-hint">{t('scan.pasteHint')}</p>

  {#if stream}
    <CameraControls {camera} onSwitch={switchCamera} onTorch={setTorch} onZoom={setZoom} />
  {/if}

  <!-- svelte-ignore a11y_media_has_caption -->
  <video bind:this={video} class={{ hidden: !stream }} muted playsinline aria-label={t('scan.camera')}></video>

  <div role="status" aria-live="polite" class="stack">
    {#if lastRead && live}
      <div class="live stack">
        <p class="now">{t('scan.readPart', { index: lastRead.index + 1, total: lastRead.total })}</p>
        <PartGrid partial={live} current={lastRead.index} />
        <p class="muted">
          {t('scan.progress', { found: received(live).length, total: live.total })} · {t('scan.missingList', { list: positions(missing(live)) })}
        </p>
      </div>
    {/if}
    {#if notice}<p class="msg warn">{notice}</p>{/if}
    {#if error}<p class="msg error">{error}</p>{/if}
  </div>

  {#if partials.length}
    <PartialList {partials} {lastRead} bind:viewKey onCopy={copyPartial} onDiscard={discard} />
  {/if}

  {#if result}
    <ScanResult {result} onCopyError={() => (error = t('output.copyFailed'))} />
  {/if}
</section>

<TagReader />

<ScanLog />

<style>
  /* Drag and drop and ⌘V mean nothing on a touch-only device. */
  @media (hover: none) and (pointer: coarse) {
    .paste-hint {
      display: none;
    }
  }
  p {
    margin: 0;
  }
  .drop {
    outline: 2px dashed transparent;
    outline-offset: -6px;
    transition: outline-color 0.15s;
  }
  .drop.dragging {
    outline-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 6%, var(--surface));
  }
  video {
    width: 100%;
    max-height: 60vh;
    border-radius: 8px;
    background: #000;
    object-fit: contain;
  }
  video.hidden {
    display: none;
  }
  .live {
    border: 1px solid var(--accent);
    border-radius: 8px;
    padding: 10px 12px;
    gap: 8px;
  }
  .now {
    font-weight: 700;
    font-size: 15px;
  }
</style>
