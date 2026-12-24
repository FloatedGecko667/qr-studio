// EPC numbers for UHF RFID tags, entered as hex.

/** The length field of an EPC Gen2 tag allows at most 31 words of 16 bits. */
const MAX_WORDS = 31;

export type EpcResult = { status: 'empty' } | { status: 'ok'; hex: string; bits: number } | { status: 'hex' } | { status: 'length' };

/** Checks an EPC; spaces are ignored and full-width characters are narrowed. */
export function parseEpc(value: string): EpcResult {
  const hex = value.normalize('NFKC').replace(/\s/g, '').toUpperCase();
  if (!hex) return { status: 'empty' };
  if (!/^[0-9A-F]+$/.test(hex)) return { status: 'hex' };
  if (hex.length % 4 !== 0 || hex.length / 4 > MAX_WORDS) return { status: 'length' };
  return { status: 'ok', hex, bits: hex.length * 4 };
}
