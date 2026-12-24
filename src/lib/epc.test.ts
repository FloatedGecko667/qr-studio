import { expect, it } from 'vitest';
import { parseEpc } from './epc';

it('parseEpc accepts whole words of hex and reports the size', () => {
  expect(parseEpc(' 3034 257b f719 4e40 0000 1a85 ')).toEqual({ status: 'ok', hex: '3034257BF7194E4000001A85', bits: 96 });
  expect(parseEpc('Ｅ２８０')).toEqual({ status: 'ok', hex: 'E280', bits: 16 });
  expect(parseEpc('F'.repeat(124))).toMatchObject({ status: 'ok', bits: 496 });
});

it('parseEpc names what is wrong', () => {
  expect(parseEpc('  ').status).toBe('empty');
  expect(parseEpc('30G4').status).toBe('hex');
  expect(parseEpc('30342').status).toBe('length');
  expect(parseEpc('F'.repeat(128)).status).toBe('length');
});
