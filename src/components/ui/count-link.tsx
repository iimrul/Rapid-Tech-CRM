import Link from 'next/link';
import { cn } from '@/lib/cn';

type CountLinkProps = {
  href: string;
  label: string;
  count: number;
  className?: string;
};

/**
 * A number with its name, as one link to where those things are listed.
 * Read out as "Open projects 3"; drawn with the number on top.
 */
export function CountLink({ href, label, count, className }: CountLinkProps) {
  return (
    <Link
      href={href}
      className={cn(
        'flex flex-col-reverse rounded-card bg-panel px-4 py-3 transition-colors hover:bg-panel/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
        className,
      )}
    >
      <span className="text-xs text-ink-soft">{label}</span>{' '}
      <span className="text-2xl font-medium">{count}</span>
    </Link>
  );
}
