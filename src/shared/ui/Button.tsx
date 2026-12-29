import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../../core/utils/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  iconStart?: ReactNode;
  iconEnd?: ReactNode;
}

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-[40px] sm:min-h-[36px] px-3.5 text-sm rounded-[10px] gap-1.5',
  md: 'min-h-[44px] px-4.5 text-sm rounded-[12px] gap-2',
  lg: 'min-h-[48px] px-6 text-base rounded-[14px] gap-2.5',
};

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--accent)] text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)] border border-transparent shadow-sm',
  secondary:
    'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] hover:border-[var(--border-strong)] border border-[var(--border-subtle)]',
  ghost:
    'bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] border border-transparent',
  danger:
    'bg-[var(--danger-soft)] text-[var(--danger)] hover:bg-[var(--danger)] hover:text-white border border-transparent',
};

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  iconStart,
  iconEnd,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'yal-focus inline-flex items-center justify-center font-semibold whitespace-nowrap shrink-0 transition-all duration-150 ease-out active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none cursor-pointer',
        sizeClasses[size],
        variantClasses[variant],
        fullWidth && 'w-full',
        className
      )}
      {...rest}
    >
      {iconStart && <span className="inline-flex shrink-0">{iconStart}</span>}
      <span className="truncate">{children}</span>
      {iconEnd && <span className="inline-flex shrink-0">{iconEnd}</span>}
    </button>
  );
}
