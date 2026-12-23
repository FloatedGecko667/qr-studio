// Ways an image reaches the scan screen besides the file picker: paste, drop and the share target.

const SHARE_CACHE = 'qr-studio-share';

/** Calls `read` with files pasted anywhere, unless the focus is in a text field. Returns the remover. */
export function onPastedFiles(read: (files: File[]) => void): () => void {
  const onPaste = (e: ClipboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, [contenteditable="true"]')) return;
    const files = [...(e.clipboardData?.files ?? [])];
    if (!files.length) return;
    e.preventDefault();
    read(files);
  };
  window.addEventListener('paste', onPaste);
  return () => window.removeEventListener('paste', onPaste);
}

interface DropOptions {
  /** Whether files are being dragged over the element. */
  onDragging: (dragging: boolean) => void;
  onFiles: (files: File[]) => void;
}

/** Svelte action: accepts files dropped on the element. */
export function fileDrop(node: HTMLElement, { onDragging, onFiles }: DropOptions) {
  const hasFiles = (e: DragEvent) => [...(e.dataTransfer?.types ?? [])].includes('Files');
  const over = (e: DragEvent) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    onDragging(true);
  };
  const leave = (e: DragEvent) => {
    // Moving over a child fires dragleave on the parent; only leaving the element counts.
    if (!node.contains(e.relatedTarget as Node | null)) onDragging(false);
  };
  const drop = (e: DragEvent) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    onDragging(false);
    onFiles([...(e.dataTransfer?.files ?? [])]);
  };
  node.addEventListener('dragover', over);
  node.addEventListener('dragleave', leave);
  node.addEventListener('drop', drop);
  return {
    destroy() {
      node.removeEventListener('dragover', over);
      node.removeEventListener('dragleave', leave);
      node.removeEventListener('drop', drop);
    },
  };
}

/**
 * Reads the images shared to the app from Cache Storage (see public/share-target-sw.js) and deletes
 * them at once. Null where Cache Storage does not exist.
 */
export async function takeSharedImages(): Promise<File[] | null> {
  if (!('caches' in window)) return null;
  const files: File[] = [];
  try {
    const cache = await caches.open(SHARE_CACHE);
    for (const req of await cache.keys()) {
      const res = await cache.match(req);
      const blob = await res?.blob();
      if (blob) files.push(new File([blob], 'shared', { type: blob.type }));
    }
  } finally {
    await caches.delete(SHARE_CACHE).catch(() => undefined);
  }
  return files;
}
