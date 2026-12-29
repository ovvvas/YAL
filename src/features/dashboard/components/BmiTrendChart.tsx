import { useMemo, useState } from 'react';
import { useAppSettings } from '../../../core/context/AppSettingsContext';
import { formatWeight, localizeDigits } from '../../../core/utils/format';
import { computeBmi, formatCalendarDate, getBmiCategory } from '../../profile/analytics';
import type { WeightEntry } from '../../profile/types';

export interface BmiTrendChartProps {
  entries: readonly WeightEntry[];
  heightCm: number;
}

const BMI_MIN = 15;
const BMI_MAX = 36;

export function BmiTrendChart({ entries, heightCm }: BmiTrendChartProps) {
  const { settings, t } = useAppSettings();
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const data = useMemo(
    () =>
      entries
        .map((entry) => ({
          entry,
          bmi: computeBmi(entry.weightKg, heightCm),
        }))
        .filter((item): item is { entry: WeightEntry; bmi: number } => item.bmi !== null),
    [entries, heightCm]
  );

  if (data.length === 0) return null;

  const width = 560;
  const height = 200;
  const padTop = 14;
  const padBottom = 30;
  const padLeft = 36;
  const padRight = 18;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const yForBmi = (bmi: number) => {
    const clamped = Math.max(BMI_MIN, Math.min(BMI_MAX, bmi));
    const ratio = (clamped - BMI_MIN) / (BMI_MAX - BMI_MIN);
    return padTop + plotH - ratio * plotH;
  };

  const xForIdx = (idx: number) => {
    if (data.length === 1) return padLeft + plotW / 2;
    return padLeft + (idx / (data.length - 1)) * plotW;
  };

  const linePath = data
    .map((d, idx) => `${idx === 0 ? 'M' : 'L'} ${xForIdx(idx).toFixed(1)} ${yForBmi(d.bmi).toFixed(1)}`)
    .join(' ');

  const zones = [
    { from: BMI_MIN, to: 18.5, fill: 'rgba(59, 130, 246, 0.10)', key: 'underweight' as const },
    { from: 18.5, to: 25, fill: 'rgba(16, 185, 129, 0.13)', key: 'normal' as const },
    { from: 25, to: 30, fill: 'rgba(245, 158, 11, 0.13)', key: 'overweight' as const },
    { from: 30, to: BMI_MAX, fill: 'rgba(239, 68, 68, 0.11)', key: 'obese' as const },
  ];

  const active = activeIdx !== null ? data[activeIdx] : data[data.length - 1];

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-[var(--text-secondary)]">
          {formatCalendarDate(active.entry.dateKey, settings.language, settings.numeralStyle)}
        </span>
        <span className="flex items-center gap-2 font-num">
          <span className="font-semibold text-[var(--text-primary)]">
            {localizeDigits(active.bmi.toFixed(1), settings.numeralStyle)} BMI
          </span>
          <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
          <span className="text-[var(--text-secondary)]">
            {formatWeight(
              active.entry.weightKg,
              settings.unitSystem,
              settings.numeralStyle,
              settings.language
            )}
          </span>
          <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
          <span className="font-medium text-[var(--accent)]">
            {t(`dash.bmiCat.${getBmiCategory(active.bmi)}`)}
          </span>
        </span>
      </div>

      <div className="w-full overflow-x-auto" dir="ltr">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[300px] select-none"
          role="img"
          aria-label={t('dash.bmiTitle')}
        >
          {/* Category bands */}
          {zones.map((z) => {
            const yTop = yForBmi(z.to);
            const yBot = yForBmi(z.from);
            return (
              <rect
                key={z.key}
                x={padLeft}
                y={yTop}
                width={plotW}
                height={Math.max(0, yBot - yTop)}
                fill={z.fill}
              />
            );
          })}

          {/* Threshold ticks */}
          {[18.5, 25, 30].map((tick) => {
            const y = yForBmi(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="var(--border-subtle)"
                  strokeDasharray="3 3"
                />
                <text
                  x={padLeft - 6}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="var(--text-muted)"
                  fontSize={10}
                >
                  {localizeDigits(tick, settings.numeralStyle)}
                </text>
              </g>
            );
          })}

          {/* BMI trend line */}
          {data.length > 1 && (
            <path
              d={linePath}
              fill="none"
              stroke="var(--accent)"
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {/* Data points */}
          {data.map((d, idx) => {
            const cx = xForIdx(idx);
            const cy = yForBmi(d.bmi);
            const isSelected = activeIdx === idx || (activeIdx === null && idx === data.length - 1);
            return (
              <g
                key={d.entry.id}
                className="cursor-pointer"
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => setActiveIdx(idx)}
              >
                <circle cx={cx} cy={cy} r={12} fill="transparent" />
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSelected ? 5.5 : 3.5}
                  fill="var(--bg-surface)"
                  stroke="var(--accent)"
                  strokeWidth={2.5}
                />
              </g>
            );
          })}

          {/* X-axis start/end labels */}
          <text x={padLeft} y={height - 10} textAnchor="start" fill="var(--text-muted)" fontSize={10}>
            {formatCalendarDate(data[0].entry.dateKey, settings.language, settings.numeralStyle, {
              month: 'short',
              day: 'numeric',
            })}
          </text>
          {data.length > 1 && (
            <text
              x={width - padRight}
              y={height - 10}
              textAnchor="end"
              fill="var(--text-muted)"
              fontSize={10}
            >
              {formatCalendarDate(
                data[data.length - 1].entry.dateKey,
                settings.language,
                settings.numeralStyle,
                { month: 'short', day: 'numeric' }
              )}
            </text>
          )}
        </svg>
      </div>

      {/* Category legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-blue-500/35" aria-hidden="true" />
          {t('dash.bmiCat.underweight')} (&lt;18.5)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500/40" aria-hidden="true" />
          {t('dash.bmiCat.normal')} (18.5–24.9)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-amber-500/40" aria-hidden="true" />
          {t('dash.bmiCat.overweight')} (25–29.9)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-red-500/35" aria-hidden="true" />
          {t('dash.bmiCat.obese')} (30+)
        </span>
      </div>
    </div>
  );
}
