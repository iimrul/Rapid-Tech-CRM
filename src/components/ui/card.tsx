import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

const tones = {
  white: 'bg-card',
  glass: 'bg-card/60 backdrop-blur-sm',
  lime: 'on-light bg-lime',
} as const;

type CardProps = {
  tone?: keyof typeof tones;
  title?: string;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
};

export function Card({ tone = 'white', title, actions, className, children }: CardProps) {
  return (
    <div className={cn('rounded-card p-5', tones[tone], className)}>
      {title || actions ? (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title ? <h3 className="text-lg font-medium">{title}</h3> : <span />}
          {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </div>
  );
}
