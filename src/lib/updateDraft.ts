// Keeps what was typed across the reload that applies an app update. Nothing is written at any
// other time. The copy lives in this tab's sessionStorage and is removed as soon as it is read.

export const DRAFT_KEY = 'qr-studio:update-draft';
/** The reload follows at once; anything older was never meant to be restored. */
const MAX_AGE_MS = 60_000;
/** How long after a new worker takes over an unload still counts as the update's reload. */
const RELOAD_WINDOW_MS = 10_000;

const parts = new Map<string, () => unknown>();

function encode(_key: string, value: unknown): unknown {
  if (!(value instanceof Uint8Array)) return value;
  return { $bytes: btoa(Array.from(value, (b) => String.fromCharCode(b)).join('')) };
}

function decode(_key: string, value: unknown): unknown {
  const b64 = (value as { $bytes?: unknown } | null)?.$bytes;
  return typeof b64 === 'string' ? Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) : value;
}

/** Reads the saved parts and removes them from storage, whether or not they can be used. */
export function takeDraft(now = Date.now()): Record<string, unknown> {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (raw === null) return {};
    sessionStorage.removeItem(DRAFT_KEY);
    const draft = JSON.parse(raw, decode) as { at?: unknown; parts?: unknown };
    const fresh = typeof draft.at === 'number' && now - draft.at < MAX_AGE_MS;
    return fresh && typeof draft.parts === 'object' && draft.parts ? (draft.parts as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function saveDraft(now = Date.now()): void {
  try {
    const saved = Object.fromEntries(Array.from(parts, ([name, get]) => [name, get()]));
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ at: now, parts: saved }, encode));
  } catch {
    // Storage disabled or full: the update still goes ahead, without the typed input.
  }
}

// Read once at start-up, so the stored copy is gone before anything else runs.
const restored = takeDraft();

/**
 * Registers a piece of input. `set` is called right away if the reload saved a value for it; the
 * value is untrusted and must be checked. Returns a function that stops keeping it.
 */
export function keepAcrossUpdate(name: string, get: () => unknown, set: (value: Record<string, unknown>) => void): () => void {
  const value = restored[name];
  delete restored[name];
  if (typeof value === 'object' && value) set(value as Record<string, unknown>);
  parts.set(name, get);
  return () => parts.delete(name);
}

/** Saves the input when the page is unloaded because a new service worker took over. */
export function watchForUpdate(): void {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker) return;
  let changedAt = -Infinity;
  navigator.serviceWorker.addEventListener('controllerchange', () => (changedAt = Date.now()));
  addEventListener('pagehide', () => {
    if (Date.now() - changedAt < RELOAD_WINDOW_MS) saveDraft();
  });
}
