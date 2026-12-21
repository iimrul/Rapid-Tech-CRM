// Money is kept as a whole number of the smallest currency unit ("minor
// units": 1,500.50 is 150050), so sums never drift by rounding.

/** The largest amount that can be typed: 99,999,999,999.99. */
export const MAX_MONEY_MINOR = 9_999_999_999_999;

// Digits, optionally with thousands commas in groups of three, and at most
// two decimals. (\d is ASCII digits only.)
const AMOUNT = /^(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/;

/**
 * Reads an amount as people type it ("1500", "1,500.50") into minor units.
 * Returns null for anything that is not a plain amount, and for one that is
 * too large. The number is built from the digits, never by multiplying a
 * fraction, so 0.29 is exactly 29.
 */
export function moneyToMinor(text: string): number | null {
  const match = AMOUNT.exec(text.trim());
  if (!match) return null;
  const whole = match[1].replaceAll(',', '');
  if (whole.length > 13) return null;
  const minor = Number(whole) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return minor <= MAX_MONEY_MINOR ? minor : null;
}

/** Minor units for people: "1,500.50". No currency sign. */
export function formatMoney(minor: number): string {
  const sign = minor < 0 ? '-' : '';
  const amount = Math.abs(minor);
  const whole = String(Math.trunc(amount / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const cents = String(amount % 100).padStart(2, '0');
  return `${sign}${whole}.${cents}`;
}
