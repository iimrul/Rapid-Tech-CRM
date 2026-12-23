import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The CRM has two looks, day and night. Every colour a screen uses is a named
// colour from src/app/globals.css, and each look is one list of those names.
// These tests read the stylesheet and the screens' source as text.

const css = readFileSync('src/app/globals.css', 'utf8');

/** The named colours written inside the block that starts with `opening`. */
function colours(opening: string): Record<string, string> {
  const start = css.indexOf(opening);
  if (start < 0) return {};
  const block = css.slice(start, css.indexOf('}', start));
  const found: Record<string, string> = {};
  for (const [, name, value] of block.matchAll(/--color-([a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    found[name] = value.toLowerCase();
  }
  return found;
}

const day = colours('@theme {');
const night = colours("[data-theme='dark'] {");
const island = colours('@utility on-light {');

function luminance(hex: string): number {
  const channel = (at: number): number => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** The WCAG contrast of two colours: 1 (the same) to 21 (black on white). */
function contrast(one: string, other: string): number {
  const [light, dark] = [luminance(one), luminance(other)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

/** Every line of the screens' source, as "file:line  text". */
const lines = sources('src').flatMap((path) =>
  readFileSync(path, 'utf8')
    .split(/\r?\n/)
    .map((text, index) => ({ path, text, at: `${path}:${index + 1}  ${text.trim()}` })),
);

it('the night list names every colour the day list names', () => {
  expect(Object.keys(day).length).toBeGreaterThan(10);
  expect(Object.keys(night).sort()).toEqual(Object.keys(day).sort());
});

it('the on-light class puts the day colours back', () => {
  for (const name of ['ink', 'ink-soft', 'line', 'card', 'panel', 'danger', 'teal', 'teal-deep', 'on-solid']) {
    expect(island, name).toHaveProperty(name);
  }
  for (const [name, value] of Object.entries(island)) {
    expect(value, name).toBe(day[name]);
  }
});

// Text colour, then the background it is drawn on.
const PAIRS: [string, string][] = [
  ['ink', 'page'],
  ['ink', 'panel'],
  ['ink', 'card'],
  ['ink', 'wash-lime'],
  ['ink', 'wash-cream'],
  ['ink', 'wash-pink'],
  ['ink-soft', 'panel'],
  ['ink-soft', 'card'],
  ['ink-soft', 'wash-lime'],
  ['ink-soft', 'wash-cream'],
  ['ink-soft', 'wash-pink'],
  ['danger', 'card'],
  ['teal-deep', 'card'],
  ['on-solid', 'ink'],
  ['on-solid', 'teal-deep'],
  ['on-solid', 'danger'],
];

describe.each([
  ['by day', day],
  ['by night', night],
])('text is readable %s', (_when, look) => {
  it('every text colour stands out from its background, at least 4.5 to 1', () => {
    const tooFaint = PAIRS.map(([text, background]) => ({
      pair: `${text} on ${background}`,
      ratio: contrast(look[text] ?? '#000000', look[background] ?? '#000000'),
    }))
      .filter(({ ratio }) => ratio < 4.5)
      .map(({ pair, ratio }) => `${pair}: ${ratio.toFixed(2)}`);
    expect(tooFaint).toEqual([]);
  });

  it('what sits on lime is drawn in the day colours, and reads on it', () => {
    expect(contrast(day.ink, look.lime ?? '#000000')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(day['ink-soft'], look.lime ?? '#000000')).toBeGreaterThanOrEqual(4.5);
  });
});

it('no screen names a fixed white or black, which night mode could not change', () => {
  const fixed =
    /\b(?:bg|text|border|ring|outline|fill|stroke|from|to|via|divide|placeholder|decoration|accent|caret)-(?:white|black)\b/;
  // The logo preview in Settings shows the logo as the invoice paper will.
  const paper = 'src/app/(app)/settings/logo-card.tsx';
  expect(lines.filter(({ path, text }) => path !== paper && fixed.test(text)).map(({ at }) => at)).toEqual([]);
});

it('what sits on lime or on an avatar keeps the day colours', () => {
  const lime = lines.filter(({ path, text }) => path.endsWith('.tsx') && /\bbg-lime\b/.test(text));
  expect(lime.length).toBeGreaterThan(5);
  expect(lime.filter(({ text }) => !text.includes('on-light')).map(({ at }) => at)).toEqual([]);
  expect(readFileSync('src/components/ui/avatar.tsx', 'utf8')).toContain('on-light');
});

it('the dim layer behind a dialog is the scrim, not the text colour', () => {
  for (const path of [
    'src/components/ui/dialog.tsx',
    'src/components/ui/confirm-dialog.tsx',
    'src/components/shell/app-shell.tsx',
  ]) {
    expect(readFileSync(path, 'utf8'), path).toContain('bg-scrim/');
  }
  expect(lines.filter(({ text }) => text.includes('Overlay') && text.includes('bg-ink/')).map(({ at }) => at)).toEqual(
    [],
  );
});
