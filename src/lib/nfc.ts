// Web NFC (Chrome on Android) and tag ids typed by an RFID reader.

import type { ScanOutcome } from './scan';

/** The parts of the Web NFC API used here; TypeScript's DOM library does not include it. */
export interface NdefRecord {
  recordType: string;
  mediaType?: string | null;
  encoding?: string | null;
  data?: DataView | null;
  toRecords?: () => NdefRecord[] | null;
}

export interface NdefReadingEvent extends Event {
  /** Tag UID as "04:a2:…", or '' when the tag has none. */
  serialNumber: string;
  message: { records: readonly NdefRecord[] };
}

export interface NdefRecordInit {
  recordType: string;
  mediaType?: string;
  lang?: string;
  data: string | Uint8Array<ArrayBuffer>;
}

interface NdefReader extends EventTarget {
  scan(options?: { signal?: AbortSignal }): Promise<void>;
  write(message: { records: NdefRecordInit[] }, options?: { overwrite?: boolean; signal?: AbortSignal }): Promise<void>;
}

/** True when the browser has Web NFC; the device can still lack NFC or have it turned off. */
export const nfcSupported = () => 'NDEFReader' in globalThis;

export const createReader = () => new (globalThis as unknown as { NDEFReader: new () => NdefReader }).NDEFReader();

/** Smart posters hold records of their own; deeper nesting is not followed. */
const MAX_DEPTH = 2;

const toHex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join(' ').toUpperCase();

/** The bytes as text, or as hex when they are not printable UTF-8. */
function printable(bytes: Uint8Array): string {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    // oxlint-disable-next-line no-control-regex -- control characters mark binary data
    if (!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)) return text;
  } catch {
    // Not UTF-8.
  }
  return toHex(bytes);
}

function decodeText(bytes: Uint8Array, encoding: string | null | undefined): string {
  try {
    return new TextDecoder(encoding || 'utf-8').decode(bytes);
  } catch {
    return printable(bytes);
  }
}

function readRecord(record: NdefRecord, depth: number): ScanOutcome[] {
  const { recordType: type, data } = record;
  if (type === 'smart-poster' && depth < MAX_DEPTH) {
    try {
      return (record.toRecords?.() ?? []).flatMap((r) => readRecord(r, depth + 1));
    } catch {
      return [];
    }
  }
  // Local types (":act", ":s") only describe the smart poster around them.
  if (type === 'empty' || type.startsWith(':') || !data?.byteLength) return [];
  const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength).slice();
  const outcome = (label: string, text: string): ScanOutcome => ({ text, format: `NFC ${label}`, compressed: false, parts: 1, bytes });
  if (type === 'url' || type === 'absolute-url') return [outcome('URL', decodeText(bytes, 'utf-8'))];
  if (type === 'text') return [outcome('Text', decodeText(bytes, record.encoding))];
  return [outcome((type === 'mime' && record.mediaType) || type, printable(bytes))];
}

/** Every readable record of a tag, in order. */
export const readRecords = (records: readonly NdefRecord[]): ScanOutcome[] => records.flatMap((r) => readRecord(r, 0));

export type NfcError = 'permission' | 'unavailable' | 'off' | 'failed';

/** Why `scan()` was refused. */
export function nfcError(e: unknown): NfcError {
  switch ((e as Error | null)?.name) {
    case 'NotAllowedError':
      return 'permission';
    case 'NotSupportedError':
      return 'unavailable';
    case 'NotReadableError':
      return 'off';
    default:
      return 'failed';
  }
}

/** One line typed by an RFID reader. Full-width hex (typed through a Japanese IME) becomes half-width. */
export function readerOutcome(line: string): ScanOutcome | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  const narrow = trimmed.normalize('NFKC');
  const text = /^[0-9a-f]+$/i.test(narrow) ? narrow : trimmed;
  return { text, format: 'RFID', compressed: false, parts: 1, bytes: new TextEncoder().encode(text) };
}
