import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Avatar } from './avatar';

type ListCardProps = {
  href: string;
  selected: boolean;
  title: string;
  subtitle?: string;
  /** Shows an initials avatar for this name. */
  avatarName?: string;
  /** A small row under the title, for dates or counts. */
  meta?: ReactNode;
  badge?: ReactNode;
  className?: string;
};

/** One record in the middle panel's list. The selected card is lime. */
export function ListCard({
  href,
  selected,
  title,
  subtitle,
  avatarName,
  meta,
  badge,
  className,
}: ListCardProps) {
  return (
    <Link
      href={href}
      aria-current={selected ? 'true' : undefined}
      className={cn(
        'block rounded-card p-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
        selected ? 'on-light bg-lime' : 'bg-card hover:bg-card/60',
        className,
      )}
    >
      <div className="flex items-start gap-3">
        {avatarName ? <Avatar name={avatarName} /> : null}
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-medium">{title}</p>
          {subtitle ? <p className="truncate text-sm text-ink-soft">{subtitle}</p> : null}
        </div>
        {badge ? <div className="shrink-0">{badge}</div> : null}
      </div>
      {meta ? (
        <div className="mt-3 flex items-center gap-2 text-xs text-ink-soft">{meta}</div>
      ) : null}
    </Link>
  );
}
