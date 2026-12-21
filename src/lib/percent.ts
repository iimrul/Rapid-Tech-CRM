// Percentages (a tax rate) are kept as whole hundredths of a percent, so
// 7.5 % is 750 and nothing is ever rounded on the way in.

/** "7.5" → 750. Null for anything that is not 0 to 100 with at most two decimals. */
export function parsePercent(typed: string): number | null {
  const match = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(typed.trim());
  if (!match) return null;
  const hundredths = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return hundredths <= 10_000 ? hundredths : null;
}

/** 750 → "7.5"; 1000 → "10". */
export function formatPercent(hundredths: number): string {
  const whole = Math.trunc(hundredths / 100);
  const rest = String(hundredths % 100).padStart(2, '0').replace(/0+$/, '');
  return rest === '' ? String(whole) : `${whole}.${rest}`;
}
