'use client';

import { Menu as MenuIcon, Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useTransition } from 'react';
import { BrandMark } from '@/components/brand/brand';
import { Avatar } from '@/components/ui/avatar';
import { IconButton } from '@/components/ui/icon-button';
import { Menu } from '@/components/ui/menu';
import { PillButton } from '@/components/ui/pill-button';
import type { Viewer } from '@/server/auth/viewer';
import { Bell } from './bell';
import { newItemsFor } from './menu';
import { SearchBox } from './search-box';
import { signOutEverywhere } from './sign-out-button';
import { useTheme } from './theme';

type TopBarProps = {
  viewer: Viewer;
  /** Opens the menu drawer (the button only shows on a phone). */
  onOpenMenu: () => void;
};

export function TopBar({ viewer, onOpenMenu }: TopBarProps) {
  const [signingOut, startSignOut] = useTransition();
  const { theme, toggle: switchTheme } = useTheme();

  return (
    <header className="flex items-center gap-2 px-1 md:gap-3">
      <IconButton icon={MenuIcon} label="Open menu" className="md:hidden" onClick={onOpenMenu} />
      {/* On a phone the name shares the row with the search button, New and
          the avatar: it is a size smaller there, and on a very narrow screen
          it ends in "…" rather than taking a second line. */}
      <Link
        href="/home"
        className="flex min-w-0 items-center gap-2 rounded-full px-2 py-1 text-base font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus md:text-lg"
      >
        <BrandMark className="h-5 shrink-0 md:h-6" />
        <span className="truncate">Rapid Tech CRM</span>
      </Link>

      {/* From 768 px the search box sits in the bar. Below that a round link
          leads to the search page, which has the box: one box on screen. */}
      <SearchBox className="ml-4 hidden w-full max-w-sm md:block" />

      <div className="ml-auto flex shrink-0 items-center gap-2">
        <Link
          href="/search"
          aria-label="Search"
          title="Search"
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-line bg-card/50 text-ink transition-colors hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus md:hidden"
        >
          <Search aria-hidden="true" className="size-4" />
        </Link>
        <Bell />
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
              className="rounded-full transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-50"
            >
              <Avatar name={viewer.name} />
            </button>
          }
          items={[
            { label: 'Profile', href: '/profile' },
            // Names what choosing it does, so it reads "Day mode" while the CRM is dark.
            { label: theme === 'dark' ? 'Day mode' : 'Night mode', onSelect: switchTheme },
            { label: 'Sign out', onSelect: () => startSignOut(signOutEverywhere) },
          ]}
        />
      </div>
    </header>
  );
}
