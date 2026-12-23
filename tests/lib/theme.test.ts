import { describe, expect, it } from 'vitest';
import { pickTheme, THEME_KEY, THEME_SCRIPT, type Theme } from '@/lib/theme';

// What was saved on the device, whether the device itself is set to dark,
// and the look the CRM should then have.
const CASES: [saved: string | null, deviceIsDark: boolean, look: Theme][] = [
  ['dark', false, 'dark'],
  ['light', true, 'light'],
  [null, true, 'dark'],
  [null, false, 'light'],
  // Anything that is not one of the two words counts as nothing saved.
  ['blue', true, 'dark'],
  ['', false, 'light'],
];

describe('pickTheme', () => {
  it.each(CASES)('with %j saved and the device dark: %j, the look is %s', (saved, deviceIsDark, look) => {
    expect(pickTheme(saved, deviceIsDark)).toBe(look);
  });
});

type FakePage = {
  saved?: string | null;
  deviceIsDark?: boolean;
  /** The browser refuses to read what was saved (private mode, storage switched off). */
  storageRefused?: boolean;
  /** The browser cannot say what the device prefers. */
  noPreference?: boolean;
};

/** Runs the head script as a browser would, with stand-ins for the three things it touches. */
function lookAfterScript(page: FakePage): string | undefined {
  let look: string | undefined;
  const localStorage = {
    getItem(key: string): string | null {
      if (page.storageRefused) throw new Error('The operation is insecure.');
      return key === THEME_KEY ? (page.saved ?? null) : null;
    },
  };
  const matchMedia = (query: string): { matches: boolean } => {
    if (page.noPreference) throw new Error('matchMedia is not a function');
    return { matches: query === '(prefers-color-scheme: dark)' && Boolean(page.deviceIsDark) };
  };
  const document = {
    documentElement: {
      setAttribute(name: string, value: string): void {
        if (name === 'data-theme') look = value;
      },
    },
  };
  new Function('localStorage', 'matchMedia', 'document', THEME_SCRIPT)(localStorage, matchMedia, document);
  return look;
}

describe('the script in the page head', () => {
  it.each(CASES)('with %j saved and the device dark: %j, it sets %s, as pickTheme says', (saved, deviceIsDark, look) => {
    expect(lookAfterScript({ saved, deviceIsDark })).toBe(look);
    expect(lookAfterScript({ saved, deviceIsDark })).toBe(pickTheme(saved, deviceIsDark));
  });

  it('lets the device decide when the browser refuses to read what was saved', () => {
    expect(lookAfterScript({ storageRefused: true, deviceIsDark: true })).toBe('dark');
    expect(lookAfterScript({ storageRefused: true, deviceIsDark: false })).toBe('light');
  });

  it('uses the day look when the browser cannot say what the device prefers', () => {
    expect(lookAfterScript({ noPreference: true })).toBe('light');
    expect(lookAfterScript({ noPreference: true, saved: 'dark' })).toBe('dark');
  });
});
