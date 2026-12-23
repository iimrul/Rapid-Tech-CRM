import {
  ChartColumn,
  FolderKanban,
  Handshake,
  House,
  ListChecks,
  ReceiptText,
  Settings,
  SquareCheckBig,
  Target,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import type { Viewer } from '@/server/auth/viewer';

// What the side menu and the "+ New" button offer. Later phases add their
// items to the two tables below; anything marked adminOnly is left out for
// members, so a member is never even shown a link to it.

export type MenuItem = { id: string; label: string; href: string; icon: LucideIcon };
export type MenuSection = { id: string; label: string | null; items: MenuItem[] };
export type NewItem = { label: string; href: string };

const SECTIONS: (MenuSection & { adminOnly?: boolean })[] = [
  {
    id: 'main',
    label: null,
    items: [
      { id: 'home', label: 'Home', href: '/home', icon: House },
      { id: 'my-work', label: 'My Work', href: '/my-work', icon: SquareCheckBig },
      { id: 'analytics', label: 'Analytics', href: '/analytics', icon: ChartColumn },
    ],
  },
  {
    id: 'sales',
    label: 'Sales',
    items: [{ id: 'leads', label: 'Leads', href: '/leads', icon: Target }],
  },
  {
    id: 'customers',
    label: 'Customers',
    items: [{ id: 'clients', label: 'Clients', href: '/clients', icon: Handshake }],
  },
  {
    id: 'work',
    label: 'Work',
    items: [
      { id: 'projects', label: 'Projects', href: '/projects', icon: FolderKanban },
      { id: 'tasks', label: 'Tasks', href: '/tasks', icon: ListChecks },
    ],
  },
  {
    id: 'money',
    label: 'Money',
    adminOnly: true,
    items: [{ id: 'invoices', label: 'Invoices', href: '/invoices', icon: ReceiptText }],
  },
  {
    id: 'admin',
    label: 'Admin',
    adminOnly: true,
    items: [
      { id: 'team', label: 'Team', href: '/team', icon: UsersRound },
      { id: 'settings', label: 'Settings', href: '/settings', icon: Settings },
    ],
  },
];

const NEW_ITEMS: (NewItem & { adminOnly?: boolean })[] = [
  { label: 'Lead', href: '/leads/new' },
  { label: 'Client', href: '/clients/new' },
  { label: 'Project', href: '/projects/new' },
  { label: 'Task', href: '/tasks/new' },
  { label: 'Invoice', href: '/invoices/new', adminOnly: true },
];

export function menuFor(viewer: Viewer): MenuSection[] {
  return SECTIONS.filter((section) => !section.adminOnly || viewer.role === 'admin').map(
    ({ id, label, items }) => ({ id, label, items }),
  );
}

export function newItemsFor(viewer: Viewer): NewItem[] {
  return NEW_ITEMS.filter((item) => !item.adminOnly || viewer.role === 'admin').map(
    ({ label, href }) => ({ label, href }),
  );
}

/** True on the item's own page and on every page beneath it. */
export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
