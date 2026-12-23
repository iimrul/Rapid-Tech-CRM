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

it('the on-light class puts the day text colour back, and nothing else', () => {
  // Only an avatar uses it now: initials on a soft colour that is bright in both looks.
  expect(island).toEqual({ ink: day.ink });
});

// Text colour, then the background it is drawn on.
const PAIRS: [string, string][] = [
  ['ink', 'page'],
  ['ink', 'panel'],
  ['ink', 'card'],
  ['ink', 'wash'],
  ['ink-soft', 'panel'],
  ['ink-soft', 'card'],
  ['ink-soft', 'wash'],
  ['danger', 'card'],
  ['on-solid', 'ink'],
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
});

it('no screen names a fixed white or black, which night mode could not change', () => {
  const fixed =
    /\b(?:bg|text|border|ring|outline|fill|stroke|from|to|via|divide|placeholder|decoration|accent|caret)-(?:white|black)\b/;
  // The logo preview in Settings shows the logo as the invoice paper will.
  const paper = 'src/app/(app)/settings/logo-card.tsx';
  expect(lines.filter(({ path, text }) => path !== paper && fixed.test(text)).map(({ at }) => at)).toEqual([]);
});

it('only an avatar keeps the day text colour at night', () => {
  // Its soft background colours are bright in both looks.
  const users = lines.filter(({ path, text }) => path.endsWith('.tsx') && /\bon-light\b/.test(text)).map(({ path }) => path);
  expect([...new Set(users)]).toEqual(['src/components/ui/avatar.tsx']);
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

it('no class name has run into the one after it', () => {
  // "hover:bg-cardfocus-visible:outline-2" is two names with the space lost:
  // neither does anything, and nothing else says so.
  const joined = /-[a-z0-9]+(?:hover|focus-visible|focus-within|focus|active|disabled|dark|placeholder):[a-z[]/;
  expect(lines.filter(({ text }) => joined.test(text)).map(({ at }) => at)).toEqual([]);
});

describe('the ring that shows where the keyboard is', () => {
  it('is drawn in the focus colour, never in the text colour', () => {
    // An element may change the text colour for itself (an avatar does), and
    // a ring in the text colour would then be dark on the dark page around it.
    expect(lines.filter(({ text }) => /\boutline-ink\b/.test(text)).map(({ at }) => at)).toEqual([]);
    expect(lines.filter(({ text }) => /\bfocus-visible:outline-focus\b/.test(text)).length).toBeGreaterThan(10);
  });

  it.each([
    ['by day', day],
    ['by night', night],
  ])('stands out from every background %s, at least 3 to 1', (_when, look) => {
    expect(look).toHaveProperty('focus');
    for (const background of ['page', 'panel', 'card']) {
      expect(contrast(look.focus ?? '#000000', look[background] ?? '#000000'), background).toBeGreaterThanOrEqual(3);
    }
  });
});

it('the choice the keyboard is on, in a menu or a list of clients, is pale blue', () => {
  // It has to be told from the card behind it, by day and by night.
  const picker = readFileSync('src/components/ui/client-picker.tsx', 'utf8');
  expect(picker).toContain("index === active && 'bg-brand-soft'");
  expect(readFileSync('src/components/ui/menu.tsx', 'utf8')).toContain('data-[highlighted]:bg-brand-soft');
  for (const look of [day, night]) {
    expect(contrast(look['brand-soft'] ?? '#000000', look.card ?? '#000000')).toBeGreaterThanOrEqual(1.1);
  }
});

const BRAND_ROLES = ['brand', 'brand-deep', 'brand-soft', 'good', 'attention', 'wash', 'chart', 'chart-soft', 'brand-panel-ink'];

/** `top` at that strength over `under`, as the browser mixes a tint such as bg-good/12. */
function over(top: string, strength: number, under: string): string {
  const part = (hex: string, at: number): number => parseInt(hex.slice(at, at + 2), 16);
  return `#${[1, 3, 5]
    .map((at) => Math.round(part(top, at) * strength + part(under, at) * (1 - strength)).toString(16).padStart(2, '0'))
    .join('')}`;
}

// Text, then what it is drawn on: a name, or [tint, strength, what the tint lies on].
type Ground = string | [string, number, string];
const BRAND_PAIRS: [string, Ground][] = [
  ['on-solid', 'brand'],
  ['on-solid', 'good'],
  ['brand-deep', 'brand-soft'],
  ['ink', 'brand-soft'],
  ['ink-soft', 'brand-soft'],
  ['brand-deep', ['brand', 0.12, 'card']],
  ['brand-deep', ['brand', 0.12, 'brand-soft']],
  ['good', 'card'],
  ['good', ['good', 0.12, 'card']],
  ['good', ['good', 0.12, 'brand-soft']],
  ['attention', 'card'],
  ['attention', ['attention', 0.12, 'card']],
  ['ink', 'wash'],
  ['ink-soft', 'wash'],
  ['brand-panel-ink', 'brand-panel'],
  // A red or grey label: its own colour, faint, over a card or over what is selected.
  ['danger', ['danger', 0.1, 'card']],
  ['danger', ['danger', 0.1, 'brand-soft']],
  ['ink-soft', ['ink', 0.08, 'wash']],
  ['ink-soft', ['ink', 0.08, 'brand-soft']],
];

describe.each([
  ['by day', day],
  ['by night', night],
])('the brand colours %s', (_when, look) => {
  it('are all named', () => {
    for (const role of BRAND_ROLES) expect(look, role).toHaveProperty(role);
  });

  it('carry readable text, at least 4.5 to 1', () => {
    const colourOf = (ground: Ground): string =>
      typeof ground === 'string'
        ? (look[ground] ?? '#000000')
        : over(look[ground[0]] ?? '#000000', ground[1], look[ground[2]] ?? '#000000');
    const tooFaint = BRAND_PAIRS.map(([text, ground]) => ({
      pair: `${text} on ${JSON.stringify(ground)}`,
      ratio: contrast(look[text] ?? '#000000', colourOf(ground)),
    }))
      .filter(({ ratio }) => ratio < 4.5)
      .map(({ pair, ratio }) => `${pair}: ${ratio.toFixed(2)}`);
    expect(tooFaint).toEqual([]);
  });

  it('give a chart bars that stand out from the card, at least 3 to 1', () => {
    expect(contrast(look.chart ?? '#000000', look.card ?? '#000000')).toBeGreaterThanOrEqual(3);
  });
});

it('the brand colour is the logo’s blue: the vivid one by day, the lighter one by night', () => {
  expect(day.brand).toBe('#0063fd');
  expect(night.brand).toBe('#3a86ff');
});

const SHARED_PIECES = [
  ...['badge', 'card', 'pill-button', 'tabs', 'stage-bar', 'list-card', 'icon-button', 'empty-state'].map(
    (name) => `src/components/ui/${name}.tsx`,
  ),
  'src/components/shell/side-menu.tsx',
  'src/components/shell/bell.tsx',
  'src/app/error.tsx',
  'src/app/ui-kit/page.tsx',
];
// The old look's two colours, as a class name, a tone or a word in a note.
const OLD_COLOUR = /\b(?:lime|teal)\b/i;

it('the shared pieces name no lime and no teal', () => {
  const left = lines.filter(({ path, text }) => SHARED_PIECES.includes(path) && OLD_COLOUR.test(text));
  expect(left.map(({ at }) => at)).toEqual([]);
});

it('the main button is the brand blue, and what is selected is the pale blue', () => {
  const read = (path: string): string => readFileSync(path, 'utf8');
  // Hovering deepens the blue: fading it would leave its lettering too faint.
  expect(read('src/components/ui/pill-button.tsx')).toContain("primary: 'bg-brand text-on-solid hover:bg-brand-deep'");
  for (const path of ['src/components/ui/tabs.tsx', 'src/components/ui/list-card.tsx', 'src/components/shell/side-menu.tsx']) {
    expect(read(path), path).toContain('bg-brand-soft');
    expect(read(path), path).toContain('text-brand-deep');
  }
  expect(read('src/components/ui/card.tsx')).toContain("white: 'border border-line bg-card'");
  for (const look of [day, night]) {
    expect(contrast(look['on-solid'] ?? '#000000', look['brand-deep'] ?? '#000000')).toBeGreaterThanOrEqual(4.5);
  }
});

it('a status tone is one of the five the badge knows', async () => {
  const { PROJECT_STATUS_TONES } = await import('@/lib/project-stages');
  const { LEAD_STAGE_TONES } = await import('@/lib/lead-stages');
  const { INVOICE_STATUS_TONES } = await import('@/lib/invoice-status');
  // Blue is under way, green is finished well.
  expect(PROJECT_STATUS_TONES.active).toBe('brand');
  expect(PROJECT_STATUS_TONES.completed).toBe('good');
  expect(LEAD_STAGE_TONES.won).toBe('good');
  expect(INVOICE_STATUS_TONES.sent).toBe('brand');
  expect(INVOICE_STATUS_TONES.partly_paid).toBe('brand');
  expect(INVOICE_STATUS_TONES.paid).toBe('good');
  const known = ['neutral', 'brand', 'good', 'attention', 'danger'];
  for (const tone of [
    ...Object.values(PROJECT_STATUS_TONES),
    ...Object.values(LEAD_STAGE_TONES),
    ...Object.values(INVOICE_STATUS_TONES),
  ]) {
    expect(known).toContain(tone);
  }
});

// The invoice PDF is not a screen, and keeps its present look, lime label and all.
const INVOICE_PDF = 'src/server/invoices/pdf.tsx';

it('no screen names lime or teal any more', () => {
  const named = lines.filter(({ path, text }) => path !== INVOICE_PDF && OLD_COLOUR.test(text));
  expect(named.map(({ at }) => at)).toEqual([]);
});

it('the two lists name no lime, teal or three-colour wash', () => {
  for (const look of [day, night]) {
    for (const gone of ['lime', 'teal', 'teal-deep', 'wash-lime', 'wash-cream', 'wash-pink']) {
      expect(look, gone).not.toHaveProperty(gone);
    }
  }
  // The wash is one pale blue fading into the panel.
  expect(css).toContain('var(--color-wash) 0%');
});

it('a printed page uses the day colours', () => {
  expect(css).toMatch(/@media screen\s*\{\s*\[data-theme='dark'\]\s*\{/);
});

it('the hint in an empty field is one rule, not a class on each field', () => {
  expect(lines.filter(({ text }) => /placeholder:text-/.test(text)).map(({ at }) => at)).toEqual([]);
  expect(css).toMatch(/::placeholder\s*\{[^}]*color:\s*var\(--color-ink-soft\)[^}]*opacity:\s*1/);
});

it('a dialog and the phone’s menu have a hairline edge, which shows at night', () => {
  for (const path of [
    'src/components/ui/dialog.tsx',
    'src/components/ui/confirm-dialog.tsx',
    'src/components/shell/app-shell.tsx',
  ]) {
    expect(readFileSync(path, 'utf8'), path).toContain('border border-line');
  }
});

it('the page is pale and the text navy by day', () => {
  expect(day.page).toBe('#eef2f8');
  expect(day.ink).toBe('#0e1726');
  expect(contrast(night.ink ?? '#000000', night.page ?? '#ffffff')).toBeGreaterThanOrEqual(12);
});
