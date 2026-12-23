import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { changeSpoken, changeText, type Change } from '@/lib/analytics';
import { cn } from '@/lib/cn';

// The small pill beside a figure that says how it stands against the same
// days of last month. More is green and less is red; the arrow says the same
// as the colour, and a screen reader is given the comparison in full.
const LOOKS = {
  up: { Icon: ArrowUpRight, tone: 'bg-good/12 text-good' },
  down: { Icon: ArrowDownRight, tone: 'bg-danger/10 text-danger' },
  same: { Icon: Minus, tone: 'bg-ink/8 text-ink-soft' },
} as const;

export type ChangeChipProps = {
  change: Change;
  /** Puts a difference into words: a count as it is, an amount in the currency. */
  write: (difference: number) => string;
  className?: string;
};

export function ChangeChip({ change, write, className }: ChangeChipProps) {
  const { Icon, tone } = LOOKS[change.direction];
  return (
    <span
      className={cn(
        'inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-medium whitespace-nowrap',
        tone,
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      <span aria-hidden="true">{changeText(change, write)}</span>
      <span className="sr-only">{changeSpoken(change, write)}</span>
    </span>
  );
}
