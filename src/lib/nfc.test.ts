import { describe, expect, it } from 'vitest';
import { nfcError, readerOutcome, readRecords, type NdefRecord } from './nfc';

const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const utf8 = (s: string) => view(new TextEncoder().encode(s));
const summary = (records: NdefRecord[]) => readRecords(records).map((r) => [r.format, r.text]);

describe('readRecords', () => {
  it('reads links and text in order', () => {
    expect(
      summary([
        { recordType: 'url', data: utf8('https://example.com/') },
        { recordType: 'text', encoding: 'utf-8', data: utf8('こんにちは') },
      ]),
    ).toEqual([
      ['NFC URL', 'https://example.com/'],
      ['NFC Text', 'こんにちは'],
    ]);
  });

  it('honours the UTF-16 encoding of text records', () => {
    const data = view(new Uint8Array([0x42, 0x30, 0x44, 0x30]));
    expect(summary([{ recordType: 'text', encoding: 'utf-16le', data }])).toEqual([['NFC Text', 'あい']]);
  });

  it('keeps the media type, and shows binary data as hex', () => {
    expect(
      summary([
        { recordType: 'mime', mediaType: 'text/vcard', data: utf8('BEGIN:VCARD\r\nEND:VCARD') },
        { recordType: 'mime', mediaType: 'application/vnd.wfa.wsc', data: view(new Uint8Array([0x10, 0x0e, 0x00, 0xff])) },
      ]),
    ).toEqual([
      ['NFC text/vcard', 'BEGIN:VCARD\r\nEND:VCARD'],
      ['NFC application/vnd.wfa.wsc', '10 0E 00 FF'],
    ]);
  });

  it('respects the offset of the data view', () => {
    const bytes = new TextEncoder().encode('xxabcxx');
    expect(summary([{ recordType: 'text', data: new DataView(bytes.buffer, 2, 3) }])).toEqual([['NFC Text', 'abc']]);
  });

  it('opens smart posters, without their local records', () => {
    const inner: NdefRecord[] = [
      { recordType: 'url', data: utf8('https://example.com/poster') },
      { recordType: ':act', data: view(new Uint8Array([0])) },
    ];
    expect(summary([{ recordType: 'smart-poster', data: utf8('x'), toRecords: () => inner }])).toEqual([['NFC URL', 'https://example.com/poster']]);
    const broken = () => {
      throw new Error('malformed');
    };
    expect(summary([{ recordType: 'smart-poster', toRecords: broken }])).toEqual([]);
  });

  it('stops at self-nested smart posters', () => {
    const loop: NdefRecord = { recordType: 'smart-poster', toRecords: () => [loop] };
    expect(summary([loop])).toEqual([]);
  });

  it('skips empty records', () => {
    expect(summary([{ recordType: 'empty' }, { recordType: 'text', data: utf8('') }])).toEqual([]);
  });
});

it('nfcError names the reason', () => {
  const named = (name: string) => nfcError(new DOMException('', name));
  expect(['NotAllowedError', 'NotSupportedError', 'NotReadableError', 'InvalidStateError'].map(named)).toEqual(['permission', 'unavailable', 'off', 'failed']);
});

describe('readerOutcome', () => {
  it('trims the line and narrows full-width hex only', () => {
    expect(readerOutcome(' E2801160600002 \t')?.text).toBe('E2801160600002');
    expect(readerOutcome('Ｅ２８０')?.text).toBe('E280');
    expect(readerOutcome('棚Ａ')?.text).toBe('棚Ａ');
  });

  it('ignores blank lines', () => {
    expect(readerOutcome('  ')).toBeNull();
  });
});
