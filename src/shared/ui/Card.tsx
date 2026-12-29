import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../../core/utils/cn';

export type CardPadding = 'none' | 'sm' | 'md' | 'lg';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  padding?: CardPadding;
  muted?: boolean;
  children: ReactNode;
}

const paddingClasses: Record<CardPadding, string> = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6',
};

export function Card({
  padding = 'md',
  muted = false,
  className,
  children,
  ...rest
}: CardProps) {
  return (
    <div
      className={cn(
        'rounded-[var(--radius-card)] border border-[var(--border-subtle)] transition-colors duration-150',
        muted ? 'bg-[var(--bg-surface-muted)]' : 'bg-[var(--bg-surface)]',
        paddingClasses[padding],
        className
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CardDivider({ className }: { className?: string }) {
  return <div className={cn('h-px bg-[var(--border-subtle)] w-full', className)} role="separator" />;
}
