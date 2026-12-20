import { expect, it } from 'vitest';
import { readFilter, withFilter } from '@/app/(app)/clients/filter';

it('reads the search and status from the address, falling back to active clients', () => {
  expect(readFilter({})).toEqual({ q: '', status: 'active' });
  expect(readFilter({ q: '  acme ', status: 'inactive' })).toEqual({
    q: 'acme',
    status: 'inactive',
  });
  expect(readFilter({ q: 'acme', status: 'all' })).toEqual({ q: 'acme', status: 'all' });
});

it('copes with anything an address can carry', () => {
  expect(readFilter({ q: ['first', 'second'], status: ['all', 'inactive'] })).toEqual({
    q: 'first',
    status: 'all',
  });
  expect(readFilter({ status: 'archived' })).toEqual({ q: '', status: 'active' });
  expect(readFilter({ status: 'ALL' })).toEqual({ q: '', status: 'active' });
  expect(readFilter({ q: 'x'.repeat(500) }).q).toHaveLength(200);
});

it('builds addresses that keep the filter and leave out the defaults', () => {
  expect(withFilter('/clients', { q: '', status: 'active' })).toBe('/clients');
  expect(withFilter('/clients/abc', { q: '', status: 'inactive' })).toBe(
    '/clients/abc?status=inactive',
  );
  expect(withFilter('/clients/new', { q: 'a&b c', status: 'all' })).toBe(
    '/clients/new?q=a%26b+c&status=all',
  );
  expect(withFilter('/clients', { q: '100%', status: 'active' })).toBe('/clients?q=100%25');
});

it('what it builds reads back the same', () => {
  const filter = { q: 'Nadia & co?#', status: 'inactive' } as const;
  const address = new URL(withFilter('/clients', filter), 'http://crm.test');
  expect(readFilter(Object.fromEntries(address.searchParams))).toEqual(filter);
});
