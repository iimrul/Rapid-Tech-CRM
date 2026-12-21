import { expect, it } from 'vitest';
import { isActivePath, menuFor, newItemsFor } from '@/components/shell/menu';
import type { Viewer } from '@/server/auth/viewer';

const admin: Viewer = {
  id: 'a',
  name: 'A',
  email: 'a@x.test',
  role: 'admin',
  mustChangePassword: false,
};
const member: Viewer = { ...admin, id: 'm', role: 'member' };

it('admins get the Admin section', () => {
  expect(menuFor(admin).map((s) => s.id)).toEqual(['main', 'customers', 'work', 'admin']);
});

it('the Work section is there for everyone', () => {
  expect(menuFor(member).map((s) => s.id)).toEqual(['main', 'customers', 'work']);
  expect(menuFor(admin).map((s) => s.id)).toEqual(['main', 'customers', 'work', 'admin']);
  expect(newItemsFor(member)).toEqual([
    { label: 'Client', href: '/clients/new' },
    { label: 'Project', href: '/projects/new' },
    { label: 'Task', href: '/tasks/new' },
  ]);
});

it('members never get a link to Team', () => {
  expect(menuFor(member).map((s) => s.id)).toEqual(['main', 'customers', 'work']);
  expect(
    menuFor(member)
      .flatMap((s) => s.items)
      .map((i) => i.href),
  ).not.toContain('/team');
});

it('lists every section’s pages for an admin', () => {
  expect(
    menuFor(admin)
      .flatMap((s) => s.items)
      .map((i) => [i.label, i.href]),
  ).toEqual([
    ['Home', '/home'],
    ['My Work', '/my-work'],
    ['Clients', '/clients'],
    ['Projects', '/projects'],
    ['Tasks', '/tasks'],
    ['Team', '/team'],
  ]);
});

it('everyone can start a new client', () => {
  expect(newItemsFor(member)[0]).toEqual({ label: 'Client', href: '/clients/new' });
});

it('a menu item is active on its own page and on pages beneath it', () => {
  expect(isActivePath('/clients', '/clients')).toBe(true);
  expect(isActivePath('/clients/new', '/clients')).toBe(true);
  expect(isActivePath('/clients-archive', '/clients')).toBe(false);
  expect(isActivePath('/home', '/clients')).toBe(false);
  // My Work's own task pages light up My Work, not Tasks.
  expect(isActivePath('/my-work/t1', '/my-work')).toBe(true);
  expect(isActivePath('/my-work/t1', '/tasks')).toBe(false);
});
