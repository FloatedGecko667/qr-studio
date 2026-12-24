import { describe, expect, it } from 'vitest';
import { buildEvent, buildGs1, buildMecard, buildUrl, buildWifi, type ContactFields, type PayloadKind } from './payload';
import { tagBytes, tagMessage, wifiCredential, writeError } from './nfcWrite';

const now = new Date('2026-12-24T00:00:00Z');
const message = (kind: PayloadKind, text: string) => tagMessage({ text, errors: [], warnings: [] }, kind, 'ja', 'id@qr-studio', now)!;
const record = (kind: PayloadKind, text: string) => message(kind, text).record;
const decoded = (data: string | Uint8Array) => (typeof data === 'string' ? data : new TextDecoder().decode(data));

describe('tagMessage', () => {
  it('writes links as URL records, with a lowercase scheme', () => {
    expect(record('url', 'https://example.com/a')).toEqual({ recordType: 'url', data: 'https://example.com/a' });
    expect(record('url', 'HTTPS://EXAMPLE.COM/a').data).toBe('https://EXAMPLE.COM/a');
    expect(record('url', 'myapp://open')).toEqual({ recordType: 'url', data: 'myapp://open' });
  });

  it('turns QR-only notations into the links phones open', () => {
    expect(record('tel', 'tel:03-1234-5678').data).toBe('tel:0312345678');
    expect(record('sms', 'SMSTO:0901234:hi there').data).toBe('sms:0901234?body=hi%20there');
    expect(record('email', 'MATMSG:TO:a@example.com;SUB:Hi;BODY:;;').data).toBe('mailto:a@example.com?subject=Hi');
    expect(record('geo', 'geo:35.6,139.7?q=Tokyo').data).toBe('geo:35.6,139.7?q=Tokyo');
  });

  it('writes plain text with its language, and leaves lists and GS1 data unchanged', () => {
    expect(record('text', 'こんにちは')).toEqual({ recordType: 'text', lang: 'ja', data: 'こんにちは' });
    expect(record('multiUrl', 'https://example.com').recordType).toBe('text');
    const gs1 = buildGs1({ value: '(10)ABC(21)1' }).text!;
    expect(record('gs1', gs1).data).toBe('10ABC\x1d211');
  });

  it('writes contacts and events as files phones can import', () => {
    const contact: ContactFields = { lastName: '山田', firstName: '太郎', org: '', title: '', tel: '', email: '', url: '', address: '', note: '' };
    const card = record('mecard', buildMecard(contact).text!);
    expect(card.mediaType).toBe('text/vcard');
    expect(decoded(card.data)).toContain('FN:太郎 山田');
    const event = buildEvent({ summary: '会議', start: '2026-12-25T10:00', end: '', allDay: false, location: '', description: '' });
    const ics = record('event', event.text!);
    expect(ics.mediaType).toBe('text/calendar');
    expect(decoded(ics.data)).toContain('BEGIN:VCALENDAR');
  });

  it('writes Wi-Fi as a credential, or as text when phones could not join it', () => {
    const wifi = (auth: 'WPA' | 'WEP' | 'SAE' | 'nopass') => message('wifi', buildWifi({ ssid: 'A;b', password: 'secret12', auth, hidden: false }).text!);
    expect(wifi('WPA').record).toEqual({ recordType: 'mime', mediaType: 'application/vnd.wfa.wsc', data: wifiCredential('A;b', 'secret12') });
    expect(wifi('nopass').record.data).toEqual(wifiCredential('A;b', null));
    expect(wifi('WPA').wifiAsText).toBe(false);
    for (const auth of ['WEP', 'SAE'] as const) {
      expect(wifi(auth).wifiAsText).toBe(true);
      expect(wifi(auth).record.recordType).toBe('text');
    }
  });

  it('writes bytes with their media type', () => {
    const bytes = (b: Uint8Array) => tagMessage({ bytes: b, errors: [], warnings: [] }, 'binary', 'ja', 'id')?.record.mediaType;
    expect(bytes(Uint8Array.of(1, 2))).toBe('application/octet-stream');
    expect(bytes(Uint8Array.of(0xff, 0xd8, 0xff))).toBe('image/jpeg');
  });

  it('is null while the content is incomplete', () => {
    expect(tagMessage(buildUrl({ url: '' }), 'url', 'ja', 'id')).toBeNull();
  });
});

it('wifiCredential nests the attributes in one credential', () => {
  const hex = [...wifiCredential('ab', 'pw')].map((b) => b.toString(16).padStart(2, '0')).join('');
  expect(hex).toBe('100e0027' + '1026000101' + '104500026162' + '100300020020' + '100f00020008' + '102700027077' + '10200006ffffffffffff');
});

describe('tagBytes', () => {
  // The well-known encoding of https://example.com: 03 10 D1 01 0C 55 04 "example.com" FE.
  it('counts the shortened prefix, the header and the wrapping', () => {
    expect(tagBytes({ recordType: 'url', data: 'https://example.com' })).toBe(19);
    expect(tagBytes({ recordType: 'text', lang: 'ja', data: 'あ' })).toBe(13);
  });

  it('uses the long forms for larger payloads', () => {
    const size = (n: number) => tagBytes({ recordType: 'mime', mediaType: 'a/b', data: new Uint8Array(n) });
    expect(size(248)).toBe(3 + 3 + 248 + 2 + 1);
    expect(size(249)).toBe(3 + 3 + 249 + 4 + 1);
    expect(size(256)).toBe(6 + 3 + 256 + 4 + 1);
  });
});

it('writeError names the reason', () => {
  const named = (name: string) => writeError(new DOMException('', name));
  expect(['NotAllowedError', 'NotSupportedError', 'NotReadableError', 'NetworkError'].map(named)).toEqual(['occupied', 'tag', 'off', 'failed']);
});
