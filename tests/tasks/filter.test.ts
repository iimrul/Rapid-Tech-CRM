import { expect, it } from 'vitest';
import { readFilter, readShowDone, withFilter } from '@/app/(app)/tasks/filter';

const NONE = { q: '', status: 'open', assignee: '', priority: '', project: '', client: '' } as const;

it('reads the filter from the address and falls back to the defaults', () => {
  expect(readFilter({})).toEqual(NONE);
  expect(readFilter({ status: 'done', priority: 'high', assignee: 'u1' })).toMatchObject({
    status: 'done',
    priority: 'high',
    assignee: 'u1',
  });
  for (const status of ['open', 'todo', 'in_progress', 'done', 'all']) {
    expect(readFilter({ status }).status).toBe(status);
  }
  expect(readFilter({ status: 'weird', priority: 'urgent' })).toMatchObject({
    status: 'open',
    priority: '',
  });
  expect(readFilter({ q: ['  sitemap ', 'other'], project: 'p1', client: 'c1' })).toMatchObject({
    q: 'sitemap',
    project: 'p1',
    client: 'c1',
  });
  expect(readFilter({ q: 'x'.repeat(500) }).q).toHaveLength(200);
});

it('reads My Work’s switch from the address', () => {
  expect(readShowDone({ done: '1' })).toBe(true);
  expect(readShowDone({ done: 'yes' })).toBe(false);
  expect(readShowDone({})).toBe(false);
});

it('writes the filter back into an address, leaving out the defaults', () => {
  expect(withFilter('/tasks', NONE)).toBe('/tasks');
  expect(
    withFilter('/tasks/t1', { ...NONE, q: 'site map', status: 'all', assignee: 'u1' }),
  ).toBe('/tasks/t1?q=site+map&status=all&assignee=u1');
  expect(
    withFilter('/tasks', { ...NONE, priority: 'high', project: 'p1', client: 'c1' }, { x: '1' }),
  ).toBe('/tasks?priority=high&project=p1&client=c1&x=1');
});
