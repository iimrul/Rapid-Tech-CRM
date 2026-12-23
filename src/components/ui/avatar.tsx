import { avatarColor, initials } from '@/lib/avatar';
import { cn } from '@/lib/cn';

const sizes = {
  sm: 'size-8 text-xs',
  md: 'size-10 text-sm',
  lg: 'size-16 text-xl',
} as const;

type AvatarProps = {
  name: string;
  size?: keyof typeof sizes;
  className?: string;
};

/**
 * A round badge with the person's initials. It is decorative: whatever sits
 * next to it (or the button around it) carries the name for screen readers.
 */
export function Avatar({ name, size = 'md', className }: AvatarProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        // The avatar colours are light in both looks, so the initials keep the day colour.
        'on-light inline-flex shrink-0 items-center justify-center rounded-full font-medium text-ink select-none',
        sizes[size],
        className,
      )}
      style={{ backgroundColor: avatarColor(name) }}
    >
      {initials(name)}
    </span>
  );
}
