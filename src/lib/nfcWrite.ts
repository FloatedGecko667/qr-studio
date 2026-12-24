// Turns the content on the Generate tab into an NDEF message for writing NFC tags.

import { sniffImage } from './imageData';
import type { NdefRecordInit } from './nfc';
import type { Payload, PayloadKind } from './payload';
import { eventToIcs, links, parseScanned } from './payload/parse';

export interface TagMessage {
  record: NdefRecordInit;
  /** Bytes of tag memory the message takes, including its wrapping. */
  bytes: number;
  /** Wi-Fi security that phones cannot join from a tag, so it is stored as plain text. */
  wifiAsText: boolean;
}

/** Common tags and the bytes they offer for NDEF data (from their capability containers). */
export const TAGS = [
  { name: 'NTAG213', bytes: 144 },
  { name: 'NTAG215', bytes: 496 },
  { name: 'NTAG216', bytes: 872 },
] as const;

const utf8 = (s: string) => new TextEncoder().encode(s);

/** URI prefixes that NDEF stores as a single byte; longer ones first. */
const URI_PREFIXES = ['https://www.', 'http://www.', 'https://', 'http://', 'mailto:', 'tel:'];

/** One Wi-Fi Simple Configuration attribute: big-endian type and length, then the value. */
function attribute(type: number, value: Uint8Array): Uint8Array {
  const out = new Uint8Array(4 + value.length);
  const view = new DataView(out.buffer);
  view.setUint16(0, type);
  view.setUint16(2, value.length);
  out.set(value, 4);
  return out;
}

const concat = (parts: Uint8Array[]) => Uint8Array.from(parts.flatMap((p) => [...p]));

/** The Wi-Fi credential Android joins from a tag; `password` is null for open networks. */
export function wifiCredential(ssid: string, password: string | null): Uint8Array<ArrayBuffer> {
  const open = password === null;
  const credential = concat([
    attribute(0x1026, Uint8Array.of(1)), // Network index
    attribute(0x1045, utf8(ssid)),
    attribute(0x1003, Uint8Array.of(0, open ? 0x01 : 0x20)), // Authentication: open / WPA2-Personal
    attribute(0x100f, Uint8Array.of(0, open ? 0x01 : 0x08)), // Encryption: none / AES
    attribute(0x1027, utf8(password ?? '')),
    attribute(0x1020, new Uint8Array(6).fill(0xff)), // MAC address: any
  ]);
  return new Uint8Array(attribute(0x100e, credential));
}

const url = (data: string): NdefRecordInit => ({ recordType: 'url', data });
const mime = (mediaType: string, data: Uint8Array): NdefRecordInit => ({ recordType: 'mime', mediaType, data: new Uint8Array(data) });

function textRecord(text: string, kind: PayloadKind, lang: string, uid: string, now: Date): NdefRecordInit {
  const plain: NdefRecordInit = { recordType: 'text', lang, data: text };
  // GS1 element strings contain separators and must stay exactly as they are.
  if (kind === 'gs1' || kind === 'multiUrl') return plain;
  const s = parseScanned(text);
  switch (s.kind) {
    case 'url':
      // Uppercase schemes (a QR size optimisation) are not recognised on tags.
      return url(s.url.replace(/^https?:/i, (scheme) => scheme.toLowerCase()));
    case 'tel':
      return url(links.tel(s.number));
    case 'sms':
      return url(links.sms(s.number, s.message));
    case 'email':
      return url(links.mail(s.to, s.subject, s.body));
    case 'geo':
      return url(text);
    case 'wifi':
      if (s.auth === 'WEP' || s.auth === 'SAE') return plain;
      return mime('application/vnd.wfa.wsc', wifiCredential(s.ssid, s.auth === 'nopass' ? null : s.password));
    case 'contact':
      return mime('text/vcard', utf8(s.source === 'vcard' ? text : s.vcard));
    case 'event':
      return mime('text/calendar', utf8(eventToIcs(s.event, uid, now)));
    default:
      return kind === 'url' ? url(text) : plain;
  }
}

/** Tag memory for a single-record message: record header, type, payload and TLV wrapping. */
export function tagBytes(record: NdefRecordInit): number {
  let type = 1;
  let payload: number;
  if (typeof record.data !== 'string') {
    type = record.mediaType?.length ?? 0;
    payload = record.data.length;
  } else if (record.recordType === 'url') {
    const data = record.data;
    const prefix = URI_PREFIXES.find((p) => data.startsWith(p)) ?? '';
    payload = 1 + utf8(data.slice(prefix.length)).length;
  } else {
    payload = 1 + (record.lang?.length ?? 0) + utf8(record.data).length;
  }
  const message = 2 + (payload < 256 ? 1 : 4) + type + payload;
  return message + (message < 255 ? 2 : 4) + 1;
}

/** The message for `payload`, or null while the content is incomplete. */
export function tagMessage(payload: Payload, kind: PayloadKind, lang: string, uid: string, now = new Date()): TagMessage | null {
  if (payload.errors.length) return null;
  let record: NdefRecordInit;
  if (payload.bytes?.length) record = mime(sniffImage(payload.bytes) ?? 'application/octet-stream', payload.bytes);
  else if (payload.text) record = textRecord(payload.text, kind, lang, uid, now);
  else return null;
  return { record, bytes: tagBytes(record), wifiAsText: kind === 'wifi' && record.recordType === 'text' };
}

export type WriteError = 'occupied' | 'tag' | 'off' | 'failed';

/**
 * Why `write()` was refused. Permission is settled by `scan()` beforehand, so NotAllowedError
 * here means the tag already holds data and overwriting was not allowed.
 */
export function writeError(e: unknown): WriteError {
  switch ((e as Error | null)?.name) {
    case 'NotAllowedError':
      return 'occupied';
    case 'NotSupportedError':
      return 'tag';
    case 'NotReadableError':
      return 'off';
    default:
      return 'failed';
  }
}
