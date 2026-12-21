import { expect, it } from 'vitest';
import { readFilter, withFilter } from '@/app/(app)/invoices/filter';

it('the invoice list filter is read from the address, anything odd falling back', () => {
  expect(readFilter({})).toEqual({ q: '', status: '', client: '' });
  expect(readFilter({ q: '  INV-7 ', status: 'overdue', client: 'abc' })).toEqual({
    q: 'INV-7',
    status: 'overdue',
    client: 'abc',
  });
  // Unpaid: what is still owed, as Home's Outstanding opens it.
  expect(readFilter({ status: 'unpaid' }).status).toBe('unpaid');
  expect(readFilter({ status: 'lost', q: ['one', 'two'] })).toEqual({
    q: 'one',
    status: '',
    client: '',
  });
});

it('an address keeps only the filters that are set, then anything extra', () => {
  const filter = { q: 'acme', status: 'paid' as const, client: '' };
  expect(withFilter('/invoices', filter)).toBe('/invoices?q=acme&status=paid');
  expect(withFilter('/invoices/1', { q: '', status: '', client: '' })).toBe('/invoices/1');
  expect(withFilter('/invoices', filter, { client: 'c1' })).toBe(
    '/invoices?q=acme&status=paid&client=c1',
  );
});
