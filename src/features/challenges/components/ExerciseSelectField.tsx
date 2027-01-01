import type { ReactNode } from 'react';
import { useAppSettings } from '../../../core/context/AppSettingsContext';
import type { Exercise } from '../../exercises/types';

export interface ExerciseSelectFieldProps {
  id?: string;
  label?: string;
  ariaLabel?: string;
  labelIcon?: ReactNode;
  inlineIcon?: ReactNode;
  value: string;
  exercises: readonly Exercise[];
  onChange: (exerciseId: string) => void;
  allowNone?: boolean;
  noneLabel?: string;
}

export function ExerciseSelectField({
  id,
  label,
  ariaLabel,
  labelIcon,
  inlineIcon,
  value,
  exercises,
  onChange,
  allowNone = false,
  noneLabel,
}: ExerciseSelectFieldProps) {
  const { settings } = useAppSettings();
  const lang = settings.language;

  const selectEl = (
    <select
      id={id}
      aria-label={ariaLabel ?? label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="yal-focus w-full min-w-0 min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)] cursor-pointer transition-colors hover:border-[var(--text-muted)]"
    >
      {allowNone && <option value="">{noneLabel ?? '—'}</option>}
      {exercises.map((ex) => (
        <option key={ex.id} value={ex.id}>
          {ex.name[lang]}
          {ex.isCustom ? (lang === 'fa' ? ' (سفارشی)' : ' (Custom)') : ''}
        </option>
      ))}
    </select>
  );

  if (inlineIcon) {
    return (
      <div className="flex items-center gap-3">
        <span className="shrink-0 flex items-center justify-center w-9 h-9 rounded-xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)]" aria-hidden="true">
          {inlineIcon}
        </span>
        <div className="flex-1 min-w-0">{selectEl}</div>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      {(label || labelIcon) && (
        <label
          htmlFor={id}
          className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]"
        >
          {labelIcon && <span className="shrink-0 flex items-center">{labelIcon}</span>}
          {label && <span>{label}</span>}
        </label>
      )}
      {selectEl}
    </div>
  );
}
