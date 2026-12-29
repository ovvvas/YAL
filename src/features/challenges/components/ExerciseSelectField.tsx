import type { ReactNode } from 'react';
import { useAppSettings } from '../../../core/context/AppSettingsContext';
import type { Exercise } from '../../exercises/types';

export interface ExerciseSelectFieldProps {
  id?: string;
  label: string;
  labelIcon?: ReactNode;
  value: string;
  exercises: readonly Exercise[];
  onChange: (exerciseId: string) => void;
  allowNone?: boolean;
  noneLabel?: string;
}

export function ExerciseSelectField({
  id,
  label,
  labelIcon,
  value,
  exercises,
  onChange,
  allowNone = false,
  noneLabel,
}: ExerciseSelectFieldProps) {
  const { settings } = useAppSettings();
  const lang = settings.language;

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]"
      >
        {labelIcon && <span className="shrink-0 flex items-center">{labelIcon}</span>}
        <span>{label}</span>
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="yal-focus w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)] cursor-pointer transition-colors hover:border-[var(--text-muted)]"
      >
        {allowNone && <option value="">{noneLabel ?? '—'}</option>}
        {exercises.map((ex) => (
          <option key={ex.id} value={ex.id}>
            {ex.name[lang]}
            {ex.isCustom ? (lang === 'fa' ? ' (سفارشی)' : ' (Custom)') : ''}
          </option>
        ))}
      </select>
    </div>
  );
}
