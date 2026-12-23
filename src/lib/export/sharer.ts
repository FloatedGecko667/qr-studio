import { shareFiles } from './download';

type Outcome = Awaited<ReturnType<typeof shareFiles>>;

/**
 * Shares the output files made by `build`. Messaging apps often take only images, so other formats
 * fall back to PNG. The files are kept so a second tap can share at once when the first one outlived
 * the tap's permission. Resolves to null when there is nothing to share.
 */
export function createSharer<F extends string>(build: (format: F | 'png') => Promise<File[]>) {
  let prepared: { key: string; files: File[] } | null = null;
  return async (key: string, format: F): Promise<Outcome | null> => {
    let files = prepared?.key === key ? prepared.files : await build(format);
    if (!files.length) return null;
    let outcome = await shareFiles(files);
    if (outcome === 'unsupported' && format !== 'png') {
      files = await build('png');
      outcome = await shareFiles(files);
    }
    prepared = { key, files };
    return outcome;
  };
}
