'use client';

import Link from 'next/link';
import { DropdownMenu } from 'radix-ui';
import { useLayoutEffect, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type MenuItemSpec = {
  label: string;
  /** Navigate to this address when chosen. */
  href?: string;
  /** Or run this when chosen. */
  onSelect?: () => void;
  tone?: 'danger';
};

type MenuProps = {
  /** The button that opens the menu. It must be a single element. */
  trigger: ReactNode;
  items: MenuItemSpec[];
  align?: 'start' | 'end';
};

const itemClass =
  'flex cursor-pointer items-center rounded-xl px-3 py-2 text-sm outline-none select-none data-[highlighted]:bg-brand-soft';

export function Menu({ trigger, items, align = 'end' }: MenuProps) {
  const [open, setOpen] = useState(false);
  // A page that was visited stays in the document, hidden, and keeps its
  // state. A menu left open would be open again on coming back, covering the
  // page, so it is closed when its page is put away.
  useLayoutEffect(() => () => setOpen(false), []);

  return (
    <DropdownMenu.Root open={open} onOpenChange={setOpen}>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align={align}
          sideOffset={8}
          className="z-50 min-w-44 rounded-2xl bg-card p-1.5 shadow-lg ring-1 ring-line"
        >
          {items.map((item) =>
            item.href ? (
              <DropdownMenu.Item key={item.label} asChild>
                <Link href={item.href} className={cn(itemClass, item.tone === 'danger' && 'text-danger')}>
                  {item.label}
                </Link>
              </DropdownMenu.Item>
            ) : (
              <DropdownMenu.Item
                key={item.label}
                onSelect={item.onSelect}
                className={cn(itemClass, item.tone === 'danger' && 'text-danger')}
              >
                {item.label}
              </DropdownMenu.Item>
            ),
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
