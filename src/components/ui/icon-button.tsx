import type { LucideIcon } from 'lucide-react';
import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  icon: LucideIcon;
  /** Read out by screen readers and shown as the tooltip. */
  label: string;
  variant?: 'outline' | 'solid';
};

export function IconButton({
  icon: Icon,
  label,
  variant = 'outline',
  className,
  type = 'button',
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex size-10 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:pointer-events-none disabled:opacity-50',
        variant === 'solid'
          ? 'bg-brand text-on-solid hover:bg-brand-deep'
          : 'border border-line bg-card/50 text-ink hover:bg-card',
        className,
      )}
      {...rest}
    >
      <Icon aria-hidden="true" className="size-4" />
    </button>
  );
}
