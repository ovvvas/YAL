import { useAppSettings } from '../../../core/context/AppSettingsContext';
import { localizeDigits } from '../../../core/utils/format';
import { formatClockMs } from '../../timer/engine/formatClock';

export interface SplitChartDatum {
  label: string;
  durationMs: number;
  reps?: number;
}

export interface ChallengeSplitChartProps {
  title: string;
  splits: readonly SplitChartDatum[];
}

export function ChallengeSplitChart({ title, splits }: ChallengeSplitChartProps) {
  const { settings, t } = useAppSettings();
  if (splits.length === 0) return null;

  const maxDuration = Math.max(1, ...splits.map((s) => s.durationMs));

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
      <div className="space-y-2.5">
        {splits.map((split, idx) => {
          const pct = Math.max(4, Math.round((split.durationMs / maxDuration) * 100));
          return (
            <div key={`${split.label}-${idx}`} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[var(--text-secondary)]">
                  {localizeDigits(split.label, settings.numeralStyle)}
                </span>
                <span className="flex items-center gap-2 font-num text-[var(--text-muted)]">
                  {typeof split.reps === 'number' && (
                    <span>
                      {localizeDigits(split.reps, settings.numeralStyle)} {t('challenges.repsUnit')}
                    </span>
                  )}
                  {typeof split.reps === 'number' && <span aria-hidden="true">·</span>}
                  <span dir="ltr" className="font-semibold text-[var(--text-primary)]">
                    {formatClockMs(split.durationMs, settings.numeralStyle, { showTenths: true })}
                  </span>
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-[var(--bg-surface-muted)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
