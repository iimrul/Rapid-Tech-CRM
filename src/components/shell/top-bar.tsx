'use client';

import { Menu as MenuIcon, Plus } from 'lucide-react';
import Link from 'next/link';
import { useTransition } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { IconButton } from '@/components/ui/icon-button';
import { Menu } from '@/components/ui/menu';
import { PillButton } from '@/components/ui/pill-button';
import type { Viewer } from '@/server/auth/viewer';
import { newItemsFor } from './menu';
import { signOutEverywhere } from './sign-out-button';

type TopBarProps = {
  viewer: Viewer;
  /** Opens the menu drawer (the button only shows on a phone). */
  onOpenMenu: () => void;
};

export function TopBar({ viewer, onOpenMenu }: TopBarProps) {
  const [signingOut, startSignOut] = useTransition();

  return (
    <header className="flex items-center gap-3 px-1">
      <IconButton icon={MenuIcon} label="Open menu" className="md:hidden" onClick={onOpenMenu} />
      <Link
        href="/home"
        className="rounded-full px-2 py-1 text-lg font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        Rapid Tech CRM
      </Link>

      <div className="ml-auto flex items-center gap-2">
        <Menu
          trigger={
            <PillButton variant="primary" icon={Plus}>
              New
            </PillButton>
          }
          items={newItemsFor(viewer)}
        />
        <Menu
          trigger={
            // The button carries the person's name; the initials are decoration.
            <button
              type="button"
              aria-label={viewer.name}
              title={viewer.name}
              disabled={signingOut}
              className="rounded-full transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-50"
            >
              <Avatar name={viewer.name} />
            </button>
          }
          items={[
            { label: 'Profile', href: '/profile' },
            { label: 'Sign out', onSelect: () => startSignOut(signOutEverywhere) },
          ]}
        />
      </div>
    </header>
  );
}
