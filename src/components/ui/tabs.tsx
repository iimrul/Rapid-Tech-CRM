import Link from 'next/link';
import { cn } from '@/lib/cn';

export type TabSpec = { id: string; label: string; href: string };

type TabsProps = {
  tabs: TabSpec[];
  activeId: string;
  /** What the tabs choose between, for screen readers. */
  label?: string;
  className?: string;
};

/** Link-based tabs: each tab is an address, so the server decides what to show. */
export function Tabs({ tabs, activeId, label = 'Sections', className }: TabsProps) {
  return (
    <nav aria-label={label} className={className}>
      <ul className="flex flex-wrap gap-2">
        {tabs.map((tab) => {
          const active = tab.id === activeId;
          return (
            <li key={tab.id}>
              <Link
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-flex h-9 items-center rounded-full px-4 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
                  active
                    ? 'bg-brand-soft font-medium text-brand-deep'
                    : 'border border-line bg-card/40 text-ink-soft hover:bg-card',
                )}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
