import { expect, it } from 'vitest';
import { readFilter, readTab, withFilter } from '@/app/(app)/clients/filter';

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

it('adds the tab to an address after the filter', () => {
  expect(withFilter('/clients/abc', { q: '', status: 'active' }, { tab: 'projects' })).toBe(
    '/clients/abc?tab=projects',
  );
  expect(withFilter('/clients/abc', { q: 'acme', status: 'all' }, { tab: 'activity' })).toBe(
    '/clients/abc?q=acme&status=all&tab=activity',
  );
});

it('reads the tab from the address, falling back to Summary', () => {
  expect(readTab({})).toBe('summary');
  expect(readTab({ tab: 'projects' })).toBe('projects');
  expect(readTab({ tab: 'tasks' })).toBe('tasks');
  expect(readTab({ tab: ['activity', 'tasks'] })).toBe('activity');
  // A tab for admins only: the page itself shows a member the Summary instead.
  expect(readTab({ tab: 'invoices' })).toBe('invoices');
  expect(readTab({ tab: 'comments' })).toBe('comments');
  expect(readTab({ tab: 'files' })).toBe('files');
  expect(readTab({ tab: 'payments' })).toBe('summary');
  expect(readTab({ tab: 'Projects' })).toBe('summary');
});

it('what it builds reads back the same', () => {
  const filter = { q: 'Nadia & co?#', status: 'inactive' } as const;
  const address = new URL(withFilter('/clients', filter), 'http://crm.test');
  expect(readFilter(Object.fromEntries(address.searchParams))).toEqual(filter);
});
