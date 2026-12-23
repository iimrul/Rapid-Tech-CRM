'use client';

import Link from 'next/link';
import { cn } from '@/lib/cn';
import { isActivePath, type MenuSection } from './menu';

type SideMenuProps = {
  sections: MenuSection[];
  /** The address being shown, to mark the item you are on. */
  pathname: string;
  /** Icons only. Each link keeps its name for screen readers and as a tooltip. */
  collapsed?: boolean;
  /** Called when an item is chosen (the phone drawer closes itself with it). */
  onNavigate?: () => void;
};

export function SideMenu({ sections, pathname, collapsed = false, onNavigate }: SideMenuProps) {
  return (
    <nav aria-label="Main menu" className="flex flex-col gap-4">
      {sections.map((section) => (
        <div key={section.id} className="flex flex-col gap-1">
          {section.label ? (
            collapsed ? (
              <hr className="mx-2 mb-1 border-line" />
            ) : (
              <p className="px-4 pb-1 text-xs font-medium tracking-wide text-ink-soft uppercase">
                {section.label}
              </p>
            )
          ) : null}
          <ul className="flex flex-col gap-1">
            {section.items.map((item) => {
              const active = isActivePath(pathname, item.href);
              const Icon = item.icon;
              return (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    aria-label={collapsed ? item.label : undefined}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      'flex h-11 items-center gap-3 rounded-full text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
                      collapsed ? 'w-11 justify-center' : 'px-4',
                      active
                        ? 'bg-brand-soft font-medium text-brand-deep'
                        : 'text-ink hover:bg-card/70',
                    )}
                  >
                    <Icon aria-hidden="true" className="size-[18px] shrink-0" />
                    {collapsed ? null : <span className="truncate">{item.label}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
