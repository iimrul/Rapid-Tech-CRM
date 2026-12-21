import { readFileSync } from 'node:fs';
import path from 'node:path';

// The invoice PDF prints Bengali, and anything else Helvetica lacks, in Hind
// Siliguri. This says which letters that font has (any other is printed as ?,
// see pdf-model.ts), read from its character map (the 'cmap' table of a
// TrueType or OpenType file), and gives the PDF its copy of the font.

const FONTS = path.join(process.cwd(), 'src/server/invoices/fonts');

/** Hind Siliguri, by the Indian Type Foundry, under the SIL Open Font License (fonts/OFL.txt). */
export function bengaliFontFile(weight: 'regular' | 'bold'): string {
  return path.join(FONTS, weight === 'bold' ? 'HindSiliguri-Bold.ttf' : 'HindSiliguri-Regular.ttf');
}

/** How far above the baseline the PDF library sets its built-in fonts: 0.9 of the size. */
const HELVETICA_ASCENT = 0.9;

/**
 * Hind Siliguri for the PDF, as a data URL, saying its lines reach as high
 * as Helvetica's. The PDF draws a line's baseline as far below its top as
 * the tallest font on it says; with the two the same, a cell with Bengali or
 * ৳ lines up with an English one beside it. Only that number changes: the
 * letters are drawn as designed, and the tallest stay within the line
 * spacing (0.94 of the size, at most).
 */
export function bengaliFontSource(weight: 'regular' | 'bold'): string {
  const font = Buffer.from(readFileSync(bengaliFontFile(weight)));
  const view = new DataView(font.buffer, font.byteOffset, font.byteLength);
  const head = tableOffset(view, 'head');
  const hhea = tableOffset(view, 'hhea');
  const os2 = tableOffset(view, 'OS/2');
  if (head === null || hhea === null || os2 === null) {
    throw new Error(`Not a font: ${bengaliFontFile(weight)}`);
  }
  const ascent = Math.round(view.getUint16(head + 18) * HELVETICA_ASCENT);
  // Said twice: in hhea, and in OS/2 (its typo ascender), which the PDF
  // library reads instead when the font asks for it.
  view.setInt16(hhea + 4, ascent);
  view.setInt16(os2 + 68, ascent);
  return `data:font/ttf;base64,${font.toString('base64')}`;
}

let bothWeights: ReadonlySet<number> | null = null;

/** The letters both weights of Hind Siliguri have: what the PDF may print in it. */
export function bengaliFontLetters(): ReadonlySet<number> {
  if (!bothWeights) {
    const regular = codePointsIn(readFileSync(bengaliFontFile('regular')));
    const bold = codePointsIn(readFileSync(bengaliFontFile('bold')));
    bothWeights = new Set([...regular].filter((code) => bold.has(code)));
  }
  return bothWeights;
}

/**
 * The code points a font file has a glyph for. Reads the Unicode tables of
 * its character map in formats 4 (up to U+FFFF) and 12 (all of Unicode); a
 * letter mapped to glyph 0, the missing-letter box, is not counted. A file
 * that is not a font, or is cut short, gives what could be read.
 */
export function codePointsIn(fontBytes: Uint8Array): ReadonlySet<number> {
  const found = new Set<number>();
  const view = new DataView(fontBytes.buffer, fontBytes.byteOffset, fontBytes.byteLength);
  try {
    const cmap = tableOffset(view, 'cmap');
    if (cmap === null) return found;
    const encodings = view.getUint16(cmap + 2);
    for (let index = 0; index < encodings; index += 1) {
      const record = cmap + 4 + index * 8;
      const platform = view.getUint16(record);
      const encoding = view.getUint16(record + 2);
      // Unicode, or Windows' Unicode (BMP and full): not the old Mac and symbol maps.
      if (platform !== 0 && !(platform === 3 && (encoding === 1 || encoding === 10))) continue;
      const table = cmap + view.getUint32(record + 4);
      const format = view.getUint16(table);
      if (format === 4) readFormat4(view, table, found);
      else if (format === 12) readFormat12(view, table, found);
    }
  } catch (error) {
    // Reading past the end: the file is cut short or is not a font.
    if (!(error instanceof RangeError)) throw error;
  }
  return found;
}

/** Where the table with this four-letter tag starts, or null when the file has none. */
function tableOffset(view: DataView, tag: string): number | null {
  if (view.byteLength < 12) return null;
  const wanted = [...tag].reduce((sum, char) => sum * 256 + char.charCodeAt(0), 0);
  const tables = view.getUint16(4);
  for (let index = 0; index < tables; index += 1) {
    const record = 12 + index * 16;
    if (view.getUint32(record) === wanted) return view.getUint32(record + 8);
  }
  return null;
}

/** Segments of consecutive letters, each with a delta or a range of glyph numbers. */
function readFormat4(view: DataView, table: number, found: Set<number>): void {
  const segments = view.getUint16(table + 6) / 2;
  const ends = table + 14;
  const starts = ends + segments * 2 + 2;
  const deltas = starts + segments * 2;
  const rangeOffsets = deltas + segments * 2;
  for (let segment = 0; segment < segments; segment += 1) {
    const first = view.getUint16(starts + segment * 2);
    const last = view.getUint16(ends + segment * 2);
    const delta = view.getUint16(deltas + segment * 2);
    const rangeOffsetAt = rangeOffsets + segment * 2;
    const rangeOffset = view.getUint16(rangeOffsetAt);
    for (let code = first; code <= last && code !== 0xffff; code += 1) {
      let glyph: number;
      if (rangeOffset === 0) {
        glyph = (code + delta) & 0xffff;
      } else {
        glyph = view.getUint16(rangeOffsetAt + rangeOffset + (code - first) * 2);
        if (glyph !== 0) glyph = (glyph + delta) & 0xffff;
      }
      if (glyph !== 0) found.add(code);
    }
  }
}

/** Groups of consecutive letters drawn by consecutive glyphs. */
function readFormat12(view: DataView, table: number, found: Set<number>): void {
  const groups = view.getUint32(table + 12);
  for (let group = 0; group < groups; group += 1) {
    const at = table + 16 + group * 12;
    const first = view.getUint32(at);
    const last = Math.min(view.getUint32(at + 4), 0x10ffff);
    const firstGlyph = view.getUint32(at + 8);
    for (let code = first; code <= last; code += 1) {
      if (firstGlyph + (code - first) !== 0) found.add(code);
    }
  }
}
