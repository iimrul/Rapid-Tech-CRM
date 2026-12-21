/**
 * An invoice's number: the prefix from Settings (none, as a rule), the year
 * the invoice is dated, and its count, with at least four digits. The count
 * keeps going from year to year: 2026-1363, 2026-1364, then 2027-1365.
 */
export function invoiceNumber(prefix: string, issueDate: string, count: number): string {
  return `${prefix}${issueDate.slice(0, 4)}-${String(count).padStart(4, '0')}`;
}
