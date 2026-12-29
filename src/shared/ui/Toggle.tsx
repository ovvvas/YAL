import { useAppSettings } from '../../core/context/AppSettingsContext';
import { cn } from '../../core/utils/cn';

export interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
  className?: string;
}

export function Toggle({
  checked,
  onChange,
  ariaLabel,
  disabled = false,
  className,
}: ToggleProps) {
  const { direction } = useAppSettings();
  const translateClass = checked
    ? direction === 'rtl'
      ? '-translate-x-5'
      : 'translate-x-5'
    : 'translate-x-0';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'yal-focus relative inline-flex h-[44px] w-[56px] items-center justify-center shrink-0 cursor-pointer disabled:opacity-45 disabled:pointer-events-none',
        className
      )}
    >
      <span
        className={cn(
          'relative inline-flex h-7 w-12 items-center rounded-full p-0.5 transition-colors duration-150 ease-out border',
          checked
            ? 'bg-[var(--accent)] border-transparent'
            : 'bg-[var(--bg-surface-muted)] border-[var(--border-strong)]'
        )}
      >
        <span
          className={cn(
            'inline-block h-5.5 w-5.5 rounded-full bg-white shadow-sm transition-transform duration-150 ease-out',
            translateClass
          )}
        />
      </span>
    </button>
  );
}
