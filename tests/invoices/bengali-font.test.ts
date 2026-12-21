import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import {
  bengaliFontFile,
  bengaliFontLetters,
  bengaliFontSource,
  codePointsIn,
} from '@/server/invoices/bengali-font';

// The invoice PDF prints what Helvetica lacks in Hind Siliguri, so it must
// know exactly which letters that font has: any other becomes ?.

const hex = (code: number) => `U+${code.toString(16).toUpperCase().padStart(4, '0')}`;

it('both weights of the Bengali font have Bengali letters, digits, the taka sign and Latin', () => {
  for (const weight of ['regular', 'bold'] as const) {
    const letters = codePointsIn(readFileSync(bengaliFontFile(weight)));
    // ক, ৳, ০, ।, the two joiners Bengali spelling uses, and A.
    for (const code of [0x0995, 0x09f3, 0x09e6, 0x0964, 0x200c, 0x200d, 0x0041]) {
      expect(letters.has(code), `${weight} ${hex(code)}`).toBe(true);
    }
    // An emoji, a Chinese letter, and the control characters it has no glyph for.
    for (const code of [0x1f600, 0x6f22, 0x0000, 0x0009]) {
      expect(letters.has(code), `${weight} ${hex(code)}`).toBe(false);
    }
  }
});

it('the letters the PDF may print in Hind Siliguri are those both weights have', () => {
  const regular = codePointsIn(readFileSync(bengaliFontFile('regular')));
  const bold = codePointsIn(readFileSync(bengaliFontFile('bold')));
  const both = [...regular].filter((code) => bold.has(code)).sort((a, b) => a - b);
  expect([...bengaliFontLetters()].sort((a, b) => a - b)).toEqual(both);
  expect(both.length).toBeGreaterThan(400);
});

/** A font file holding nothing but a character map with one format 12 table. */
function fontWithFormat12(groups: [first: number, last: number, glyph: number][]): Uint8Array {
  const subtable = 16 + groups.length * 12;
  const cmap = 12 + subtable;
  const view = new DataView(new ArrayBuffer(28 + cmap));
  // The file's header (TrueType, one table) and its one table record.
  view.setUint32(0, 0x00010000);
  view.setUint16(4, 1);
  view.setUint32(12, 0x636d6170); // 'cmap'
  view.setUint32(20, 28);
  view.setUint32(24, cmap);
  // The character map: one encoding (Windows, full Unicode) and its table.
  view.setUint16(30, 1);
  view.setUint16(32, 3);
  view.setUint16(34, 10);
  view.setUint32(36, 12);
  view.setUint16(40, 12);
  view.setUint32(44, subtable);
  view.setUint32(52, groups.length);
  groups.forEach(([first, last, glyph], index) => {
    view.setUint32(56 + index * 12, first);
    view.setUint32(60 + index * 12, last);
    view.setUint32(64 + index * 12, glyph);
  });
  return new Uint8Array(view.buffer);
}

it('reads letters past U+FFFF, and leaves out those drawn as the missing-letter box', () => {
  const letters = codePointsIn(
    fontWithFormat12([
      [0x1f600, 0x1f602, 5],
      // Glyph 0 is the box drawn for a missing letter: U+1F610 is not in the font.
      [0x1f610, 0x1f611, 0],
    ]),
  );
  expect([...letters].sort((a, b) => a - b)).toEqual([0x1f600, 0x1f601, 0x1f602, 0x1f611]);
});

it('a file that is not a font has no letters', () => {
  expect(codePointsIn(new TextEncoder().encode('not a font')).size).toBe(0);
});

/**
 * How far above the baseline the font says its lines reach, in font units:
 * in its hhea table, and in its OS/2 table (which the PDF library reads
 * instead when the font asks for it, as Hind Siliguri does).
 */
function ascentsOf(font: Uint8Array): { hhea: number; os2: number } {
  const view = new DataView(font.buffer, font.byteOffset, font.byteLength);
  const table = (tag: number) => {
    for (let record = 12; record < 12 + view.getUint16(4) * 16; record += 16) {
      if (view.getUint32(record) === tag) return view.getUint32(record + 8);
    }
    throw new Error(`No table ${tag.toString(16)}.`);
  };
  return {
    hhea: view.getInt16(table(0x68686561) + 4),
    os2: view.getInt16(table(0x4f532f32) + 68),
  };
}

it("the PDF's copy of the font reaches as high as Helvetica, and has the same letters", () => {
  for (const weight of ['regular', 'bold'] as const) {
    const original = readFileSync(bengaliFontFile(weight));
    const source = bengaliFontSource(weight);
    expect(source.startsWith('data:font/ttf;base64,')).toBe(true);
    const copy = Buffer.from(source.slice(source.indexOf(',') + 1), 'base64');

    expect(ascentsOf(original)).toEqual({ hhea: 1116, os2: 1116 });
    // Helvetica's 0.9 of the letter size, in units of 1000: lines with
    // Bengali or ৳ get the baseline of lines without.
    expect(ascentsOf(copy)).toEqual({ hhea: 900, os2: 900 });
    // Nothing else changes: the same size, and at most the four bytes of those numbers.
    expect(copy.length).toBe(original.length);
    expect([...copy].filter((byte, index) => byte !== original[index]).length).toBeLessThanOrEqual(4);
  }
});
