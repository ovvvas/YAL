import type { CSSProperties } from 'react';
import { useAppSettings } from '../../core/context/AppSettingsContext';
import { cn } from '../../core/utils/cn';

export interface SliderProps {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  ariaLabel: string;
  valueLabel?: string;
  disabled?: boolean;
  className?: string;
}

export function Slider({
  value,
  onChange,
  min,
  max,
  step = 1,
  ariaLabel,
  valueLabel,
  disabled = false,
  className,
}: SliderProps) {
  const { direction } = useAppSettings();
  const safeMax = max === min ? min + 1 : max;
  const pct = Math.max(0, Math.min(100, ((value - min) / (safeMax - min)) * 100));
  const gradientDir = direction === 'rtl' ? 'to left' : 'to right';

  const trackStyle: CSSProperties = {
    ['--slider-track' as string]: `linear-gradient(${gradientDir}, var(--accent) 0%, var(--accent) ${pct}%, var(--bg-surface-muted) ${pct}%, var(--bg-surface-muted) 100%)`,
  };

  return (
    <div
      className={cn(
        'flex items-center gap-3 w-full',
        disabled && 'opacity-50 pointer-events-none',
        className
      )}
    >
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(e) => onChange(Number(e.target.value))}
        style={trackStyle}
        className="yal-slider flex-1"
      />
      {valueLabel && (
        <span className="font-num text-sm font-semibold text-[var(--text-primary)] min-w-[3.25rem] text-end shrink-0">
          {valueLabel}
        </span>
      )}
    </div>
  );
}
