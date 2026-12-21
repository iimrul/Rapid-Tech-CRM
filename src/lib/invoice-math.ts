// The arithmetic of an invoice, in one place: the screen, the stored totals
// and the PDF all come from these. Amounts are whole minor units (cents);
// quantities are whole thousandths (1.5 is 1500); a tax rate is in hundredths
// of a percent (7.5 % is 750). Every rounding is half up, to the cent.

type Line = { quantity: number; unitPrice: number };

/** A line's amount: quantity × unit price. */
export function lineAmount(quantity: number, unitPrice: number): number {
  return Number((BigInt(quantity) * BigInt(unitPrice) + BigInt(500)) / BigInt(1000));
}

/**
 * The lines added up, the discount taken off, and tax added on what is left.
 * The discount must not be more than the subtotal (the invoice rules refuse it).
 */
export function invoiceTotals(
  lines: readonly Line[],
  discount: number,
  taxRate: number,
): { subtotal: number; discount: number; tax: number; total: number } {
  const subtotal = lines.reduce((sum, line) => sum + lineAmount(line.quantity, line.unitPrice), 0);
  const taxable = subtotal - discount;
  const tax = Number((BigInt(taxable) * BigInt(taxRate) + BigInt(5000)) / BigInt(10000));
  return { subtotal, discount, tax, total: taxable + tax };
}

/** The largest quantity a line can have: a million. */
const MAX_QUANTITY = 1_000_000_000;

/** "2.5" → 2500. Null unless it is more than 0 and at most a million, with up to 3 decimals. */
export function parseQuantity(typed: string): number | null {
  const match = /^(\d{1,7})(?:\.(\d{1,3}))?$/.exec(typed.trim());
  if (!match) return null;
  const thousandths = Number(match[1]) * 1000 + Number((match[2] ?? '').padEnd(3, '0'));
  return thousandths > 0 && thousandths <= MAX_QUANTITY ? thousandths : null;
}

/** 2500 → "2.5"; 1000 → "1". */
export function formatQuantity(thousandths: number): string {
  const whole = Math.trunc(thousandths / 1000);
  const rest = String(thousandths % 1000).padStart(3, '0').replace(/0+$/, '');
  return rest === '' ? String(whole) : `${whole}.${rest}`;
}
