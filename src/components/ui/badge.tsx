import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

const tones = {
  neutral: 'bg-ink/8 text-ink-soft',
  lime: 'on-light bg-lime text-ink',
  teal: 'bg-teal/15 text-teal-deep',
  danger: 'bg-danger/10 text-danger',
} as const;

type BadgeProps = {
  tone?: keyof typeof tones;
  className?: string;
  children: ReactNode;
};

export function Badge({ tone = 'neutral', className, children }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-medium whitespace-nowrap',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
