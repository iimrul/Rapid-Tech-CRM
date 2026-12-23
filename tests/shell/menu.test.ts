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

it('admins get the Money and Admin sections', () => {
  expect(menuFor(admin).map((s) => s.id)).toEqual([
    'main',
    'sales',
    'customers',
    'work',
    'money',
    'admin',
  ]);
});

it('the Work section is there for everyone', () => {
  expect(menuFor(member).map((s) => s.id)).toEqual(['main', 'sales', 'customers', 'work']);
  expect(menuFor(admin).map((s) => s.id)).toContain('work');
  expect(newItemsFor(member)).toEqual([
    { label: 'Lead', href: '/leads/new' },
    { label: 'Client', href: '/clients/new' },
    { label: 'Project', href: '/projects/new' },
    { label: 'Task', href: '/tasks/new' },
  ]);
});

it('Sales has Leads, right after the first section, for both roles; New offers a lead first', () => {
  for (const viewer of [admin, member]) {
    const [main, sales] = menuFor(viewer);
    expect(main.items.map((item) => item.label)).toEqual(['Home', 'My Work', 'Analytics']);
    expect({ ...sales, items: sales.items.map(({ id, label, href }) => ({ id, label, href })) }).toEqual({
      id: 'sales',
      label: 'Sales',
      items: [{ id: 'leads', label: 'Leads', href: '/leads' }],
    });
    expect(newItemsFor(viewer)[0]).toEqual({ label: 'Lead', href: '/leads/new' });
  }
});

it('members never get a link to Team', () => {
  expect(menuFor(member).map((s) => s.id)).toEqual(['main', 'sales', 'customers', 'work']);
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
    ['Analytics', '/analytics'],
    ['Leads', '/leads'],
    ['Clients', '/clients'],
    ['Projects', '/projects'],
    ['Tasks', '/tasks'],
    ['Invoices', '/invoices'],
    ['Team', '/team'],
    ['Settings', '/settings'],
  ]);
});

it('Money is Invoices and Admin is Team and Settings, for admins only', () => {
  const sections = Object.fromEntries(
    menuFor(admin).map((section) => [section.id, section.items.map((item) => item.label)]),
  );
  expect(sections.money).toEqual(['Invoices']);
  expect(sections.admin).toEqual(['Team', 'Settings']);
  expect(menuFor(admin).find((section) => section.id === 'money')?.label).toBe('Money');
  const memberHrefs = menuFor(member).flatMap((s) => s.items.map((item) => item.href));
  for (const href of ['/invoices', '/team', '/settings']) expect(memberHrefs).not.toContain(href);
});

it('+ New offers an invoice to admins, last, and never to members', () => {
  expect(newItemsFor(admin).at(-1)).toEqual({ label: 'Invoice', href: '/invoices/new' });
  expect(newItemsFor(member).map((item) => item.label)).not.toContain('Invoice');
});

it('everyone can start a new client', () => {
  expect(newItemsFor(member)).toContainEqual({ label: 'Client', href: '/clients/new' });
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

it('Analytics is third, for members as well as admins, and lights up on its own page', () => {
  for (const viewer of [admin, member]) {
    const [main] = menuFor(viewer);
    const { id, label, href } = main.items[2];
    expect({ id, label, href }).toEqual({ id: 'analytics', label: 'Analytics', href: '/analytics' });
  }
  expect(isActivePath('/analytics', '/analytics')).toBe(true);
});
