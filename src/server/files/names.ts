// A file's name as it is kept and as it goes out in a download's header, and
// its size in words. No folders, no hidden characters, nothing that could
// break a header.

/** 25 MB: the most one file may be. */
export const MAX_FILE_BYTES = 26_214_400;
export const FILE_TOO_BIG = 'A file can be at most 25 MB.';

const MAX_NAME_LENGTH = 200;
const MAX_EXTENSION_LENGTH = 16;

// Control characters, and the marks that reverse text, which can make
// "invoice‮fdp.exe" look like a PDF.
const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

/** The name to keep: the last part of a path, without hidden characters, at most 200 long. */
export function cleanFileName(name: string): string {
  const base = (name.split(/[\\/]/).pop() ?? '').replace(HIDDEN, '').trim();
  if (base === '' || base === '.' || base === '..') return 'file';

  const characters = Array.from(base);
  if (characters.length <= MAX_NAME_LENGTH) return base;

  // Too long: shortened in the middle, so the extension (".pdf") is kept.
  const dot = base.lastIndexOf('.');
  const extension = dot > 0 ? Array.from(base.slice(dot)) : [];
  const keep = extension.length <= MAX_EXTENSION_LENGTH ? extension : [];
  return [...characters.slice(0, MAX_NAME_LENGTH - keep.length), ...keep].join('');
}

/**
 * The Content-Disposition of a download: always an attachment, with a plain
 * name for old browsers and the exact name, percent-encoded, for the rest.
 */
export function attachmentHeader(name: string): string {
  const plain = Array.from(name)
    .map((character) => (/^[\x20-\x7e]$/.test(character) && !/["\\]/.test(character) ? character : '_'))
    .join('');
  const exact = encodeURIComponent(name).replace(
    /['()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${plain}"; filename*=UTF-8''${exact}`;
}

/** "1 byte", "830 KB", "2.4 MB". */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes.toLocaleString('en-US')} ${bytes === 1 ? 'byte' : 'bytes'}`;
  if (bytes < 1_048_576) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1_048_576).toFixed(1)} MB`;
}
