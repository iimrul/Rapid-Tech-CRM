import Link from 'next/link';
import { cn } from '@/lib/cn';

type CountLinkProps = {
  href: string;
  label: string;
  /** A number of things, or an amount of money already written out. */
  count: number | string;
  className?: string;
};

const TILE = 'flex flex-col-reverse rounded-card bg-panel px-4 py-3';
// A long amount wraps rather than running out of its tile.
const FIGURE = 'text-2xl font-medium wrap-anywhere tabular-nums';

/**
 * A number with its name, as one link to where those things are listed.
 * Read out as "Open projects 3"; drawn with the number on top.
 */
export function CountLink({ href, label, count, className }: CountLinkProps) {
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
      <span className={FIGURE}>{count}</span>
    </Link>
  );
}

/** The same figure and name where there is nothing to open, such as a project's budget. */
export function CountTile({ label, count, className }: Omit<CountLinkProps, 'href'>) {
  return (
    <div className={cn(TILE, className)}>
      <span className="text-xs text-ink-soft">{label}</span>{' '}
      <span className={FIGURE}>{count}</span>
    </div>
  );
}
