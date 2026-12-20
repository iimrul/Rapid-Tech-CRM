/** Soft background colours for initials avatars. All readable under dark text. */
export const AVATAR_COLORS = [
  '#f9d5c8',
  '#fbe3a8',
  '#d5ecc2',
  '#c6e6ea',
  '#d7d5f4',
  '#f4cfe4',
] as const;

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

function firstCharacter(word: string): string {
  for (const part of graphemes.segment(word)) {
    return part.segment.toLocaleUpperCase();
  }
  return '';
}

/**
 * The first character of the first and of the last word, in any script.
 * Works on whole characters, so an emoji or a combined letter is never cut.
 */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const first = firstCharacter(words[0]);
  const last = words.length > 1 ? firstCharacter(words[words.length - 1]) : '';
  return first + last || '?';
}

/** The same name always gets the same colour. */
export function avatarColor(name: string): string {
  let hash = 0;
  for (const character of name) {
    hash = (hash * 31 + (character.codePointAt(0) ?? 0)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}
