import { Minus, Plus } from 'lucide-react';
import { useAppSettings } from '../../../core/context/AppSettingsContext';
import { localizeDigits } from '../../../core/utils/format';

interface NumberStepperProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (next: number) => void;
}

export function NumberStepper({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  onChange,
}: NumberStepperProps) {
  const { settings } = useAppSettings();
  const clamp = (n: number) => Math.max(min, Math.min(max, n));

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-[var(--text-muted)]">{label}</label>
      <div className="flex items-center justify-between gap-2 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-1">
        <button
          type="button"
          onClick={() => onChange(clamp(value - step))}
          disabled={value <= min}
          aria-label={`-${step} ${label}`}
          className="yal-focus min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-[9px] bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] disabled:opacity-40 cursor-pointer shrink-0 transition-colors"
        >
          <Minus className="w-4 h-4" />
        </button>

        <div className="flex items-baseline justify-center gap-1 min-w-0 px-1" dir="ltr">
          <span className="font-num text-base font-bold text-[var(--text-primary)]">
            {localizeDigits(value, settings.numeralStyle)}
          </span>
          {unit && <span className="text-xs text-[var(--text-muted)]">{unit}</span>}
        </div>

        <button
          type="button"
          onClick={() => onChange(clamp(value + step))}
          disabled={value >= max}
          aria-label={`+${step} ${label}`}
          className="yal-focus min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-[9px] bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] disabled:opacity-40 cursor-pointer shrink-0 transition-colors"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
