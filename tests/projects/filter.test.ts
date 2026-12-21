import { expect, it } from 'vitest';
import { readFilter, withFilter } from '@/app/(app)/projects/filter';

const NONE = { q: '', status: 'active', type: '', client: '', owner: '' } as const;

it('reads the filter from the address and falls back to the defaults', () => {
  expect(readFilter({})).toEqual(NONE);
  expect(
    readFilter({ q: '  web ', status: 'on_hold', type: 'it_support', client: 'c1', owner: 'u1' }),
  ).toEqual({ q: 'web', status: 'on_hold', type: 'it_support', client: 'c1', owner: 'u1' });
  expect(readFilter({ status: 'weird', type: 'plumbing', q: ['a', 'b'] })).toEqual({
    ...NONE,
    q: 'a',
  });
  expect(readFilter({ q: 'x'.repeat(300) }).q).toHaveLength(200);
});

it('every status the list offers can be read back', () => {
  for (const status of ['active', 'on_hold', 'completed', 'cancelled', 'all'] as const) {
    expect(readFilter({ status }).status).toBe(status);
  }
});

it('writes only what differs from the defaults, and keeps extra parameters', () => {
  expect(withFilter('/projects', NONE)).toBe('/projects');
  expect(
    withFilter(
      '/projects/p1',
      { ...NONE, q: 'web', status: 'all', type: 'it_support' },
      { tab: 'activity' },
    ),
  ).toBe('/projects/p1?q=web&status=all&type=it_support&tab=activity');
  expect(withFilter('/projects', { ...NONE, client: 'c1', owner: 'u1' })).toBe(
    '/projects?client=c1&owner=u1',
  );
});
