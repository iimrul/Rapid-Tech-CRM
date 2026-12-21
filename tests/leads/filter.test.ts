import { expect, it } from 'vitest';
import { readFilter, withFilter, type LeadListFilter } from '@/app/(app)/leads/filter';

it('an empty address asks for the open leads of anyone, of every kind', () => {
  expect(readFilter({})).toEqual({ q: '', owner: '', type: '', show: 'open' });
});

it('keeps a known kind and show, an owner as text, and a trimmed search', () => {
  expect(readFilter({ q: '  bakery ', owner: ' u1 ', type: 'it_support', show: 'all' })).toEqual({
    q: 'bakery',
    owner: 'u1',
    type: 'it_support',
    show: 'all',
  });
});

it('anything unexpected falls back to the default', () => {
  expect(readFilter({ type: 'catering', show: 'closed', q: ['first', 'second'] })).toEqual({
    q: 'first',
    owner: '',
    type: '',
    show: 'open',
  });
  expect(readFilter({ q: 'x'.repeat(500), owner: 'y'.repeat(500) })).toMatchObject({
    q: 'x'.repeat(200),
    owner: 'y'.repeat(100),
  });
});

it('withFilter leaves out the defaults, adds what is extra, and reads back the same', () => {
  const filter: LeadListFilter = { q: 'sara khan', owner: 'u1', type: 'web_software', show: 'all' };
  const href = withFilter('/leads', filter, { tab: 'tasks' });
  expect(href).toBe('/leads?q=sara+khan&owner=u1&type=web_software&show=all&tab=tasks');
  const params = Object.fromEntries(new URL(href, 'http://crm.test').searchParams);
  expect(readFilter(params)).toEqual(filter);
  expect(withFilter('/leads', readFilter({}))).toBe('/leads');
});
