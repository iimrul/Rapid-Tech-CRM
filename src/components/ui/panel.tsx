import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

type PanelProps = {
  /** `plain` is the grey panel of the menu and list; `wash` is the detail panel's colour wash. */
  tone?: 'plain' | 'wash';
  className?: string;
  children: ReactNode;
};

export function Panel({ tone = 'plain', className, children }: PanelProps) {
  return (
    <section className={cn('rounded-panel', tone === 'wash' ? 'bg-wash' : 'bg-panel', className)}>
      {children}
    </section>
  );
}
