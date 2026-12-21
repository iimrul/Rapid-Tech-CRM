import { expect, it } from 'vitest';
import { invoiceNumber } from '@/lib/invoice-number';

// The owner's numbers: the year the invoice is dated, then a count that
// keeps going from year to year (2026-1363, 2026-1364, then 2027-1365).

it("is the invoice date's year and the count, with at least four digits", () => {
  expect(invoiceNumber('', '2026-12-01', 1363)).toBe('2026-1363');
  expect(invoiceNumber('', '2027-01-02', 1364)).toBe('2027-1364');
  expect(invoiceNumber('', '2026-12-01', 7)).toBe('2026-0007');
  expect(invoiceNumber('', '2026-12-01', 123456)).toBe('2026-123456');
});

it('puts a prefix in front', () => {
  expect(invoiceNumber('RT-', '2026-12-01', 1363)).toBe('RT-2026-1363');
  expect(invoiceNumber('INV/', '2030-06-15', 1)).toBe('INV/2030-0001');
});
