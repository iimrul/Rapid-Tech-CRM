'use client';

import { useLayoutEffect } from 'react';
import { pickTheme, THEME_KEY } from '@/lib/theme';

const DEVICE_IS_DARK = '(prefers-color-scheme: dark)';

/** What this device has saved, or null: also when the browser refuses to say. */
function savedTheme(): string | null {
  try {
    return localStorage.getItem(THEME_KEY);
  } catch {
    return null;
  }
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
