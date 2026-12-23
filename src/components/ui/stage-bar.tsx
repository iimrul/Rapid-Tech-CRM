'use client';

import { cn } from '@/lib/cn';

type StageBarProps = {
  /** What the bar is, for screen readers: "Stage". */
  label: string;
  stages: readonly string[];
  /** The position of the stage the record is at. */
  current: number;
  /** Which stages are shown as passed. Leave out for every stage before the current one. */
  passed?: (index: number) => boolean;
  /** Makes every stage a button. Leave out to show the stages as plain text. */
  onSelect?: (stage: number) => void;
  disabled?: boolean;
};

const segment =
  'inline-flex h-9 w-full items-center justify-center rounded-full px-4 text-sm font-medium whitespace-nowrap transition-colors';

const looks = {
  // Stages already passed: told apart by colour alone.
  passed: 'bg-brand-soft text-brand-deep',
  current: 'bg-brand text-on-solid',
  later: 'border border-line text-ink-soft',
} as const;

/**
 * The stages a record moves through, in order, as one rounded bar with the
 * current stage in the brand blue. On a narrow screen the bar scrolls sideways, so the
 * stages never wrap out of order.
 */
export function StageBar({
  label,
  stages,
  current,
  passed = (index) => index < current,
  onSelect,
  disabled,
}: StageBarProps) {
  return (
    <div className="overflow-x-auto rounded-full">
      {/* The role is spelled out: a list without bullets is otherwise not announced as one everywhere. */}
      <ol
        role="list"
        aria-label={label}
        className="flex w-max min-w-full items-center gap-1 rounded-full bg-card/60 p-1"
      >
        {stages.map((name, index) => {
          const look = index === current ? 'current' : passed(index) ? 'passed' : 'later';
          const isCurrent = index === current;
          return (
            <li key={name} className="flex-1">
              {onSelect ? (
                <button
                  type="button"
                  aria-current={isCurrent ? 'step' : undefined}
                  disabled={disabled}
                  onClick={() => onSelect(index)}
                  className={cn(
                    segment,
                    looks[look],
                    'cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-default disabled:opacity-60',
                    look === 'current' ? 'hover:bg-brand-deep' : 'hover:bg-brand-soft/70',
                  )}
                >
                  {name}
                </button>
              ) : (
                <span aria-current={isCurrent ? 'step' : undefined} className={cn(segment, looks[look])}>
                  {name}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
