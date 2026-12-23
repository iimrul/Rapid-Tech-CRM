import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

// Blue: under way. Green: finished well. Amber: needs attention. Red: bad.
const tones = {
  neutral: 'bg-ink/8 text-ink-soft',
  brand: 'bg-brand/12 text-brand-deep',
  good: 'bg-good/12 text-good',
  attention: 'bg-attention/12 text-attention',
  danger: 'bg-danger/10 text-danger',
} as const;

export type BadgeTone = keyof typeof tones;

type BadgeProps = {
  tone?: BadgeTone;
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
