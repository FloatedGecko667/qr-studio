// Wording shared by the views of an incomplete structured-append sequence.

import { t } from './i18n/index.svelte';

/** "2, 3" for the zero-based indexes [1, 2]. */
export const positions = (list: number[]) => list.map((i) => i + 1).join(', ');

/** Stands in for the symbols `from`–`to` (zero-based) that have not been read. */
export const gapLabel = (from: number, to: number, total: number) =>
  `\n［${t('scan.gap', { range: from === to ? `${from + 1}` : `${from + 1}–${to + 1}`, total })}］\n`;
