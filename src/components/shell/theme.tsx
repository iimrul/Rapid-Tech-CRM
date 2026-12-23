'use client';

import { useLayoutEffect, useSyncExternalStore } from 'react';
import { pickTheme, THEME_KEY, type Theme } from '@/lib/theme';

const DEVICE_IS_DARK = '(prefers-color-scheme: dark)';

/**
 * What the switch was last set to in this tab. It stands in for the saved
 * choice where the browser refuses to save one (private mode, storage
 * switched off), so the switch still holds for as long as the page is open.
 */
let chosenHere: Theme | null = null;

/** What this device has saved, or null: also when the browser refuses to say. */
function savedTheme(): string | null {
  try {
    return localStorage.getItem(THEME_KEY) ?? chosenHere;
  } catch {
    return chosenHere;
  }
}

/** The look <html> carries now. */
function currentTheme(): Theme {
  return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
}

/** Puts the right look on <html>: the saved one, otherwise the device's own. */
function applyTheme(): void {
  const look = pickTheme(savedTheme(), window.matchMedia(DEVICE_IS_DARK).matches);
  document.documentElement.setAttribute('data-theme', look);
}

/**
 * Keeps the look on <html> right once the page is running. The script in the
 * page's head has already set it before anything was drawn; this
 *
 * - sets it again where React takes it off: in development, React's strict
 *   mode re-creates <html> with only the attributes written in the layout;
 * - follows the device when it changes while the CRM is open (a phone that
 *   goes dark at sunset), as long as nothing was chosen on this device;
 * - follows a choice made in another tab of the CRM.
 */
export function ThemeKeeper(): null {
  useLayoutEffect(() => {
    applyTheme();
    const device = window.matchMedia(DEVICE_IS_DARK);
    device.addEventListener('change', applyTheme);
    window.addEventListener('storage', applyTheme);
    return () => {
      device.removeEventListener('change', applyTheme);
      window.removeEventListener('storage', applyTheme);
    };
  }, []);
  return null;
}

function onThemeChange(changed: () => void): () => void {
  const observer = new MutationObserver(changed);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}

/**
 * The look that is on, and the switch that turns it over. The choice is saved
 * on this device and from then on wins over the device's own setting.
 *
 * The server cannot know the look, so it is "light" until the page is running
 * in the browser: only use this for something drawn after that, like a menu.
 */
export function useTheme(): { theme: Theme; toggle: () => void } {
  const theme = useSyncExternalStore(onThemeChange, currentTheme, () => 'light' as const);
  const toggle = (): void => {
    const next: Theme = currentTheme() === 'dark' ? 'light' : 'dark';
    chosenHere = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // The browser will not save it: the choice holds for this page only.
    }
    document.documentElement.setAttribute('data-theme', next);
  };
  return { theme, toggle };
}
