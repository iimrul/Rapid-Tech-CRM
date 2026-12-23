/** The CRM's two looks: day and night. */
export type Theme = 'light' | 'dark';

/**
 * Where a device keeps the look its person chose: the browser's localStorage,
 * holding "light" or "dark". It never leaves the device.
 */
export const THEME_KEY = 'theme';

/**
 * The look to draw: what was chosen on this device if anything was, otherwise
 * the device's own setting.
 */
export function pickTheme(saved: string | null, deviceIsDark: boolean): Theme {
  if (saved === 'dark' || saved === 'light') return saved;
  return deviceIsDark ? 'dark' : 'light';
}

/**
 * The same rule as a script for the page's head. The browser runs it while it
 * reads the page, before anything is drawn, so a page that should be dark is
 * never shown light first. It cannot import pickTheme (it runs before any of
 * the app's code has loaded), so the two are tested against each other.
 */
export const THEME_SCRIPT = `(function(){var t=null,d=false;try{t=localStorage.getItem("${THEME_KEY}")}catch(e){}try{d=matchMedia("(prefers-color-scheme: dark)").matches}catch(e){}document.documentElement.setAttribute("data-theme",t==="dark"||t==="light"?t:d?"dark":"light")})()`;
