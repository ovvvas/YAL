import type { ReactNode } from 'react';
import { cn } from '../../core/utils/cn';

export interface EmptyStateProps {
  icon?: ReactNode;
  kicker?: string;
  title: string;
  description: string;
  actions?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  kicker,
  title,
  description,
  actions,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-12 text-center flex flex-col items-center justify-center',
        className
      )}
    >
      {icon && (
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]">
          {icon}
        </div>
      )}
      {kicker && (
        <p className="text-xs font-medium text-[var(--text-muted)] mb-1.5">{kicker}</p>
      )}
      <h3 className="text-lg font-semibold text-[var(--text-primary)] max-w-md text-balance">
        {title}
      </h3>
      <p className="mt-2 text-sm text-[var(--text-muted)] max-w-lg leading-relaxed">
        {description}
      </p>
      {actions && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">{actions}</div>
      )}
    </div>
  );
}
