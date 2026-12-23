'use client';

import { ChevronsLeft, ChevronsRight, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { Dialog } from 'radix-ui';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { IconButton } from '@/components/ui/icon-button';
import { cn } from '@/lib/cn';
import type { Viewer } from '@/server/auth/viewer';
import { menuFor, type MenuSection } from './menu';
import { SideMenu } from './side-menu';
import { TopBar } from './top-bar';

// The frame every signed-in page sits in: the top bar, the menu column (a
// drawer on a phone) and the page itself.

const COLLAPSED_KEY = 'crm.menu.collapsed';
const collapsedListeners = new Set<() => void>();

function subscribeToCollapsed(listener: () => void): () => void {
  collapsedListeners.add(listener);
  window.addEventListener('storage', listener); // another tab changed it
  return () => {
    collapsedListeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {
    return false; // storage is switched off in this browser
  }
}

function writeCollapsed(collapsed: boolean): void {
  try {
    window.localStorage.setItem(COLLAPSED_KEY, collapsed ? '1' : '0');
  } catch {
    // Nothing to remember it in; the choice lasts until the page is left.
  }
  for (const listener of collapsedListeners) listener();
}

/** Whether the menu column shows icons only. Remembered in this browser. */
function useMenuCollapsed(): boolean {
  // The server cannot see the browser's storage, so it always draws the menu open.
  return useSyncExternalStore(subscribeToCollapsed, readCollapsed, () => false);
}

type MenuDrawerProps = { sections: MenuSection[]; pathname: string; onClose: () => void };

/** The phone's menu. It is only mounted while open, so its links are absent otherwise. */
function MenuDrawer({ sections, pathname, onClose }: MenuDrawerProps) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-scrim/40" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col gap-4 overflow-y-auto rounded-r-panel border border-line bg-panel p-4 outline-none"
        >
          <div className="flex items-center justify-between pl-4">
            <Dialog.Title className="text-base font-medium">Menu</Dialog.Title>
            <Dialog.Close asChild>
              <IconButton icon={X} label="Close menu" />
            </Dialog.Close>
          </div>
          <SideMenu sections={sections} pathname={pathname} onNavigate={onClose} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

type AppShellProps = { viewer: Viewer; children: ReactNode };

export function AppShell({ viewer, children }: AppShellProps) {
  const pathname = usePathname();
  const sections = menuFor(viewer);
  const collapsed = useMenuCollapsed();
  const [drawerOpen, setDrawerOpen] = useState(false);

  // The drawer belongs to narrow screens: close it if the window grows.
  useEffect(() => {
    if (!drawerOpen) return;
    const wide = window.matchMedia('(min-width: 768px)');
    const closeIfWide = () => {
      if (wide.matches) setDrawerOpen(false);
    };
    wide.addEventListener('change', closeIfWide);
    return () => wide.removeEventListener('change', closeIfWide);
  }, [drawerOpen]);

  return (
    <div className="flex min-h-dvh flex-1 flex-col gap-3 p-3 md:h-dvh md:p-4">
      <TopBar viewer={viewer} onOpenMenu={() => setDrawerOpen(true)} />

      <div className="flex min-h-0 flex-1 gap-3">
        <aside
          className={cn(
            'hidden shrink-0 flex-col gap-4 overflow-y-auto rounded-panel bg-panel p-3 md:flex',
            collapsed ? 'w-[68px]' : 'w-60',
          )}
        >
          <SideMenu sections={sections} pathname={pathname} collapsed={collapsed} />
          <div className={cn('mt-auto flex', collapsed ? 'justify-center' : 'justify-end')}>
            <IconButton
              icon={collapsed ? ChevronsRight : ChevronsLeft}
              label={collapsed ? 'Expand menu' : 'Collapse menu'}
              aria-expanded={!collapsed}
              onClick={() => writeCollapsed(!collapsed)}
            />
          </div>
        </aside>

        <main className="flex min-w-0 flex-1 flex-col md:overflow-y-auto">{children}</main>
      </div>

      {drawerOpen ? (
        <MenuDrawer sections={sections} pathname={pathname} onClose={() => setDrawerOpen(false)} />
      ) : null}
    </div>
  );
}
