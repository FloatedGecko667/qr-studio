import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DRAFT_KEY, keepAcrossUpdate, saveDraft, takeDraft } from './updateDraft';

const store = new Map<string, string>();
vi.stubGlobal('sessionStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
});

describe('update draft', () => {
  beforeEach(() => store.clear());

  it('round-trips text and bytes, then removes the stored copy', () => {
    const value = { text: 'secret', file: new Uint8Array([0, 128, 255]) };
    const stop = keepAcrossUpdate('test', () => value, () => {});
    saveDraft(1000);
    stop();
    expect(store.has(DRAFT_KEY)).toBe(true);
    expect(takeDraft(2000)).toEqual({ test: value });
    expect(store.has(DRAFT_KEY)).toBe(false);
  });

  it('removes a stale or broken copy without restoring it', () => {
    store.set(DRAFT_KEY, JSON.stringify({ at: 0, parts: { test: {} } }));
    expect(takeDraft(120_000)).toEqual({});
    expect(store.has(DRAFT_KEY)).toBe(false);
    store.set(DRAFT_KEY, '{');
    expect(takeDraft()).toEqual({});
    expect(store.has(DRAFT_KEY)).toBe(false);
  });
});
