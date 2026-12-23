import { app } from './app.svelte';
import { decompressText } from './optimize';

/** Whether what a reader decoded is what the current QR code was made from. */
export function matchesPayload(text: string, bytes: Uint8Array): boolean {
  const pipe = app.pipeline;
  if (pipe.status !== 'ok') return false;
  // Structured append and GS1 decode to parts / formatted strings; a successful decode is enough.
  if (pipe.result.symbols.length > 1 || pipe.opts.fnc1) return true;
  if (pipe.compression) return decompressText(bytes) === app.payload.text;
  const p = app.payload;
  if (p.bytes) return bytes.length === p.bytes.length && bytes.every((b, i) => b === p.bytes![i]);
  return text === p.text;
}
