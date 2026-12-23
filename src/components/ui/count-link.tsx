import Link from 'next/link';
import { cn } from '@/lib/cn';
import { ChangeChip, type ChangeChipProps } from './change-chip';

type CountLinkProps = {
  href: string;
  label: string;
  /** A number of things, or an amount of money already written out. */
  count: number | string;
  /** How the figure stands against the time before: drawn as a chip beside it. */
  change?: Pick<ChangeChipProps, 'change' | 'write'>;
  className?: string;
};

const TILE = 'flex flex-col-reverse rounded-card bg-panel px-4 py-3';
// A long amount wraps rather than running out of its tile.
const FIGURE = 'text-2xl font-medium wrap-anywhere tabular-nums';

/** The figure, with its chip beside it when there is one; a narrow tile puts the chip beneath. */
function Figure({ count, change }: Pick<CountLinkProps, 'count' | 'change'>) {
  if (!change) return <span className={FIGURE}>{count}</span>;
  return (
    <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
      <span className={`${FIGURE} min-w-0`}>{count}</span> <ChangeChip {...change} />
    </span>
  );
}

/**
 * A number with its name, as one link to where those things are listed.
 * Read out as "Open projects 3"; drawn with the number on top.
 */
export function CountLink({ href, label, count, change, className }: CountLinkProps) {
  return (
    <Link
      href={href}
      className={cn(
        TILE,
        'transition-colors hover:bg-panel/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
        className,
      )}
    >
      <span className="text-xs text-ink-soft">{label}</span>{' '}
      <Figure count={count} change={change} />
    </Link>
  );
}

/** The same figure and name where there is nothing to open, such as a project's budget. */
export function CountTile({ label, count, change, className }: Omit<CountLinkProps, 'href'>) {
  return (
    <div className={cn(TILE, className)}>
      <span className="text-xs text-ink-soft">{label}</span>{' '}
      <Figure count={count} change={change} />
    </div>
  );
}
