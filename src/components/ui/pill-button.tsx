import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ComponentProps } from 'react';
import { cn } from '@/lib/cn';

export type PillVariant = 'primary' | 'outline' | 'soft' | 'danger';

const base =
  'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:pointer-events-none disabled:opacity-50';

const variants: Record<PillVariant, string> = {
  // Hovering deepens the blue: fading it would leave its lettering too faint.
  primary: 'bg-brand text-on-solid hover:bg-brand-deep',
  outline: 'border border-line bg-card/50 text-ink hover:bg-card',
  soft: 'bg-brand-soft text-brand-deep hover:bg-brand-soft/70',
  danger: 'bg-danger text-on-solid hover:bg-danger/90',
};

type PillButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: PillVariant;
  icon?: LucideIcon;
};

export function PillButton({
  variant = 'outline',
  icon: Icon,
  className,
  children,
  type = 'button',
  ...rest
}: PillButtonProps) {
  return (
    <button type={type} className={cn(base, variants[variant], className)} {...rest}>
      {Icon ? <Icon aria-hidden="true" className="size-4" /> : null}
      {children}
    </button>
  );
}

type PillAnchorProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  variant?: PillVariant;
  icon?: LucideIcon;
};

/** A pill that is a plain link: for a file to download rather than a page of the app. */
export function PillAnchor({
  variant = 'outline',
  icon: Icon,
  className,
  children,
  ...rest
}: PillAnchorProps) {
  return (
    <a className={cn(base, variants[variant], className)} {...rest}>
      {Icon ? <Icon aria-hidden="true" className="size-4" /> : null}
      {children}
    </a>
  );
}

type PillLinkProps = ComponentProps<typeof Link> & {
  variant?: PillVariant;
  icon?: LucideIcon;
};

export function PillLink({
  variant = 'outline',
  icon: Icon,
  className,
  children,
  ...rest
}: PillLinkProps) {
  return (
    <Link className={cn(base, variants[variant], className)} {...rest}>
      {Icon ? <Icon aria-hidden="true" className="size-4" /> : null}
      {children}
    </Link>
  );
}
