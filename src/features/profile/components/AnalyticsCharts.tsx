import { useMemo, useState } from 'react';
import { useAppSettings } from '../../../core/context/AppSettingsContext';
import { formatNumber, localizeDigits } from '../../../core/utils/format';
import type { MuscleGroup } from '../../exercises/types';
import { formatCalendarDate } from '../analytics';
import { getWeightUnitShort } from '../metricsCalculator';
import type {
  HeatmapDayCell,
  StrengthChartPoint,
  VolumeBarPoint,
  WeightBmiChartPoint,
} from '../types';

/* -------------------------------------------------------------------------- */
/*                               Color Helpers                                */
/* -------------------------------------------------------------------------- */

const MUSCLE_COLORS: Partial<Record<MuscleGroup, string>> = {
  chest: '#ef4444',
  back: '#3b82f6',
  shoulders: '#f59e0b',
  biceps: '#8b5cf6',
  triceps: '#ec4899',
  quads: '#10b981',
  hamstrings: '#14b8a6',
  glutes: '#f97316',
  calves: '#06b6d4',
  core: '#eab308',
  'full-body': '#6366f1',
};

function getMuscleColor(muscle: MuscleGroup): string {
  return MUSCLE_COLORS[muscle] ?? '#64748b';
}

/* -------------------------------------------------------------------------- */
/*                              Goal Progress Ring                            */
/* -------------------------------------------------------------------------- */

export interface GoalProgressRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  tone?: 'accent' | 'success' | 'warning' | 'muted';
  label?: string;
}

export function GoalProgressRing({
  percent,
  size = 56,
  strokeWidth = 5.5,
  tone = 'accent',
  label,
}: GoalProgressRingProps) {
  const { settings } = useAppSettings();
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - clamped / 100);

  const strokeColor =
    tone === 'success'
      ? '#10b981'
      : tone === 'warning'
        ? '#f59e0b'
        : tone === 'muted'
          ? 'var(--text-muted)'
          : 'var(--accent)';

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      aria-label={label ?? `${clamped}%`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--bg-surface-muted)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-300"
        />
      </svg>
      <span className="absolute font-num text-[11px] font-bold text-[var(--text-primary)]">
        {localizeDigits(`${clamped}%`, settings.numeralStyle)}
      </span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                          Weight & BMI Trend Chart                          */
/* -------------------------------------------------------------------------- */

export interface WeightBmiLineChartProps {
  points: readonly WeightBmiChartPoint[];
  targetWeightDisplay?: number | null;
  emptyText: string;
}

export function WeightBmiLineChart({
  points,
  targetWeightDisplay = null,
  emptyText,
}: WeightBmiLineChartProps) {
  const { settings, t } = useAppSettings();
  const [mode, setMode] = useState<'weight' | 'bmi'>('weight');
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const weightUnit = getWeightUnitShort(settings.unitSystem, settings.language);

  const usable = useMemo(
    () => (mode === 'bmi' ? points.filter((p) => p.bmi !== null) : points),
    [mode, points]
  );

  if (points.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[var(--border-subtle)] px-4 py-8 text-center text-xs text-[var(--text-muted)]">
        {emptyText}
      </div>
    );
  }

  if (mode === 'bmi' && usable.length === 0) {
    return (
      <div className="space-y-3">
        <div className="flex justify-end gap-1">
          <button
            type="button"
            onClick={() => setMode('weight')}
            className="yal-focus rounded-lg px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
          >
            {t('analytics.seriesWeight')}
          </button>
          <button
            type="button"
            onClick={() => setMode('bmi')}
            className="yal-focus rounded-lg px-2.5 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg,#fff)] cursor-pointer"
          >
            BMI
          </button>
        </div>
        <div className="rounded-xl border border-dashed border-[var(--border-subtle)] px-4 py-8 text-center text-xs text-[var(--text-muted)]">
          {t('dash.bmiMissing')}
        </div>
      </div>
    );
  }

  const width = 560;
  const height = 210;
  const padTop = 16;
  const padBottom = 30;
  const padLeft = 42;
  const padRight = 18;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const rawValues = usable.map((p) => (mode === 'bmi' ? (p.bmi as number) : p.weightDisplay));
  if (mode === 'weight' && targetWeightDisplay && targetWeightDisplay > 0) {
    rawValues.push(targetWeightDisplay);
  }
  const minVal =
    mode === 'bmi'
      ? Math.min(16, Math.floor(Math.min(...rawValues) - 1))
      : Math.floor(Math.min(...rawValues) - 2);
  const maxVal =
    mode === 'bmi'
      ? Math.max(32, Math.ceil(Math.max(...rawValues) + 1))
      : Math.ceil(Math.max(...rawValues) + 2);
  const span = Math.max(1, maxVal - minVal);

  const yFor = (val: number) => padTop + plotH - ((val - minVal) / span) * plotH;
  const xFor = (idx: number) =>
    usable.length === 1 ? padLeft + plotW / 2 : padLeft + (idx / (usable.length - 1)) * plotW;

  const linePath = usable
    .map((p, i) => {
      const val = mode === 'bmi' ? (p.bmi as number) : p.weightDisplay;
      return `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(val).toFixed(1)}`;
    })
    .join(' ');

  const areaPath =
    usable.length > 1
      ? `${linePath} L ${xFor(usable.length - 1).toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${xFor(0).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';

  const safeIdx = activeIdx !== null && activeIdx < usable.length ? activeIdx : usable.length - 1;
  const active = usable[safeIdx];
  const yTicks = [minVal, minVal + span / 2, maxVal].map((v) => Math.round(v * 10) / 10);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-[var(--text-secondary)] flex flex-wrap items-center gap-2">
          <span>{formatCalendarDate(active.dateKey, settings.language, settings.numeralStyle)}</span>
          <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
          <span className="font-num font-semibold text-[var(--text-primary)]">
            {localizeDigits(active.weightDisplay.toFixed(1), settings.numeralStyle)} {weightUnit}
          </span>
          {active.bmi !== null && (
            <>
              <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
              <span className="font-num font-medium text-[var(--accent)]">
                {localizeDigits(active.bmi.toFixed(1), settings.numeralStyle)} BMI
              </span>
            </>
          )}
        </div>
        <div className="inline-flex rounded-lg bg-[var(--bg-surface-muted)] p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setMode('weight')}
            className={`yal-focus rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
              mode === 'weight'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {t('analytics.seriesWeight')}
          </button>
          <button
            type="button"
            onClick={() => setMode('bmi')}
            className={`yal-focus rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
              mode === 'bmi'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            BMI
          </button>
        </div>
      </div>

      <div className="w-full overflow-x-auto" dir="ltr">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[280px] select-none"
          role="img"
          aria-label={t('analytics.weightBmiTitle')}
          onMouseLeave={() => setActiveIdx(null)}
        >
          {/* Healthy BMI band */}
          {mode === 'bmi' && (
            <rect
              x={padLeft}
              y={yFor(Math.min(maxVal, 24.9))}
              width={plotW}
              height={Math.max(0, yFor(Math.max(minVal, 18.5)) - yFor(Math.min(maxVal, 24.9)))}
              fill="rgba(16, 185, 129, 0.14)"
            />
          )}

          {/* Gridlines */}
          {yTicks.map((tick) => (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={yFor(tick)}
                x2={width - padRight}
                y2={yFor(tick)}
                stroke="var(--border-subtle)"
                strokeDasharray="3 3"
              />
              <text
                x={padLeft - 6}
                y={yFor(tick) + 3.5}
                textAnchor="end"
                fill="var(--text-muted)"
                fontSize={10}
              >
                {localizeDigits(tick, settings.numeralStyle)}
              </text>
            </g>
          ))}

          {/* Target weight line */}
          {mode === 'weight' && targetWeightDisplay && targetWeightDisplay > 0 && (
            <g>
              <line
                x1={padLeft}
                y1={yFor(targetWeightDisplay)}
                x2={width - padRight}
                y2={yFor(targetWeightDisplay)}
                stroke="#10b981"
                strokeWidth={1.5}
                strokeDasharray="5 4"
              />
              <text
                x={width - padRight - 2}
                y={Math.max(padTop + 10, yFor(targetWeightDisplay) - 4)}
                textAnchor="end"
                fill="#10b981"
                fontSize={9.5}
                fontWeight={600}
              >
                {t('analytics.targetLabel')}: {localizeDigits(targetWeightDisplay.toFixed(1), settings.numeralStyle)}
              </text>
            </g>
          )}

          {areaPath && <path d={areaPath} fill="var(--accent)" fillOpacity={0.09} />}
          {usable.length > 1 && (
            <path
              d={linePath}
              fill="none"
              stroke="var(--accent)"
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {usable.map((p, idx) => {
            const val = mode === 'bmi' ? (p.bmi as number) : p.weightDisplay;
            const cx = xFor(idx);
            const cy = yFor(val);
            const isSelected = idx === safeIdx;
            return (
              <g
                key={p.id}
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
                  strokeWidth={2.4}
                />
              </g>
            );
          })}

          <text x={padLeft} y={height - 10} textAnchor="start" fill="var(--text-muted)" fontSize={10}>
            {formatCalendarDate(usable[0].dateKey, settings.language, settings.numeralStyle, {
              month: 'short',
              day: 'numeric',
            })}
          </text>
          {usable.length > 1 && (
            <text
              x={width - padRight}
              y={height - 10}
              textAnchor="end"
              fill="var(--text-muted)"
              fontSize={10}
            >
              {formatCalendarDate(
                usable[usable.length - 1].dateKey,
                settings.language,
                settings.numeralStyle,
                { month: 'short', day: 'numeric' }
              )}
            </text>
          )}
        </svg>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                         Strength Progression Chart                         */
/* -------------------------------------------------------------------------- */

export interface StrengthProgressionChartProps {
  points: readonly StrengthChartPoint[];
  emptyText: string;
}

export function StrengthProgressionChart({ points, emptyText }: StrengthProgressionChartProps) {
  const { settings, t } = useAppSettings();
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const weightUnit = getWeightUnitShort(settings.unitSystem, settings.language);

  if (points.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[var(--border-subtle)] px-4 py-8 text-center text-xs text-[var(--text-muted)]">
        {emptyText}
      </div>
    );
  }

  const width = 560;
  const height = 210;
  const padTop = 18;
  const padBottom = 30;
  const padLeft = 42;
  const padRight = 18;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const allVals = points.flatMap((p) => [p.estimated1RmDisplay, p.maxWeightDisplay]);
  const minVal = Math.max(0, Math.floor(Math.min(...allVals) * 0.85));
  const maxVal = Math.ceil(Math.max(...allVals) * 1.1);
  const span = Math.max(1, maxVal - minVal);

  const yFor = (val: number) => padTop + plotH - ((val - minVal) / span) * plotH;
  const xFor = (idx: number) =>
    points.length === 1 ? padLeft + plotW / 2 : padLeft + (idx / (points.length - 1)) * plotW;

  const e1rmPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(p.estimated1RmDisplay).toFixed(1)}`)
    .join(' ');
  const weightPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(p.maxWeightDisplay).toFixed(1)}`)
    .join(' ');

  const safeIdx = activeIdx !== null && activeIdx < points.length ? activeIdx : points.length - 1;
  const active = points[safeIdx];
  const yTicks = [minVal, Math.round((minVal + maxVal) / 2), maxVal];

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-[var(--text-secondary)]">
          {formatCalendarDate(active.dateKey, settings.language, settings.numeralStyle)} ·{' '}
          <span className="font-num">
            {localizeDigits(`${active.sets}×${active.reps}`, settings.numeralStyle)}
          </span>
        </span>
        <div className="flex flex-wrap items-center gap-3 font-num">
          <span className="text-[var(--accent)] font-semibold">
            {t('analytics.est1rm')}: {localizeDigits(active.estimated1RmDisplay.toFixed(1), settings.numeralStyle)} {weightUnit}
          </span>
          <span className="text-[var(--text-secondary)]">
            {t('analytics.maxWeight')}: {localizeDigits(active.maxWeightDisplay.toFixed(1), settings.numeralStyle)} {weightUnit}
          </span>
          {active.isPr && (
            <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-500">
              PR
            </span>
          )}
        </div>
      </div>

      <div className="w-full overflow-x-auto" dir="ltr">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[280px] select-none"
          role="img"
          aria-label={t('analytics.strengthTitle')}
          onMouseLeave={() => setActiveIdx(null)}
        >
          {yTicks.map((tick) => (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={yFor(tick)}
                x2={width - padRight}
                y2={yFor(tick)}
                stroke="var(--border-subtle)"
                strokeDasharray="3 3"
              />
              <text
                x={padLeft - 6}
                y={yFor(tick) + 3.5}
                textAnchor="end"
                fill="var(--text-muted)"
                fontSize={10}
              >
                {localizeDigits(tick, settings.numeralStyle)}
              </text>
            </g>
          ))}

          {points.length > 1 && (
            <>
              <path
                d={weightPath}
                fill="none"
                stroke="var(--text-muted)"
                strokeWidth={1.8}
                strokeDasharray="4 3"
              />
              <path
                d={e1rmPath}
                fill="none"
                stroke="var(--accent)"
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </>
          )}

          {points.map((p, idx) => {
            const cx = xFor(idx);
            const cy = yFor(p.estimated1RmDisplay);
            const isSelected = idx === safeIdx;
            return (
              <g
                key={p.id}
                className="cursor-pointer"
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => setActiveIdx(idx)}
              >
                <circle cx={cx} cy={cy} r={12} fill="transparent" />
                <circle
                  cx={cx}
                  cy={yFor(p.maxWeightDisplay)}
                  r={isSelected ? 4 : 2.8}
                  fill="var(--text-muted)"
                />
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSelected ? 5.5 : 3.5}
                  fill={p.isPr ? '#10b981' : 'var(--bg-surface)'}
                  stroke={p.isPr ? '#10b981' : 'var(--accent)'}
                  strokeWidth={2.2}
                />
              </g>
            );
          })}

          <text x={padLeft} y={height - 10} textAnchor="start" fill="var(--text-muted)" fontSize={10}>
            {formatCalendarDate(points[0].dateKey, settings.language, settings.numeralStyle, {
              month: 'short',
              day: 'numeric',
            })}
          </text>
          {points.length > 1 && (
            <text
              x={width - padRight}
              y={height - 10}
              textAnchor="end"
              fill="var(--text-muted)"
              fontSize={10}
            >
              {formatCalendarDate(
                points[points.length - 1].dateKey,
                settings.language,
                settings.numeralStyle,
                { month: 'short', day: 'numeric' }
              )}
            </text>
          )}
        </svg>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-[11px] text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-3.5 rounded bg-[var(--accent)]" />
          {t('analytics.est1rm')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-3.5 border-t border-dashed border-[var(--text-muted)]" />
          {t('analytics.maxWeight')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
          {t('analytics.prMarker')}
        </span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                         Weekly Volume Stacked Bar Chart                    */
/* -------------------------------------------------------------------------- */

export interface WeeklyVolumeBarChartProps {
  buckets: readonly VolumeBarPoint[];
  emptyText: string;
}

export function WeeklyVolumeBarChart({ buckets, emptyText }: WeeklyVolumeBarChartProps) {
  const { settings, t } = useAppSettings();
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const weightUnit = getWeightUnitShort(settings.unitSystem, settings.language);

  const hasData = buckets.some((b) => b.totalVolumeDisplay > 0);
  if (!hasData) {
    return (
      <div className="rounded-xl border border-dashed border-[var(--border-subtle)] px-4 py-8 text-center text-xs text-[var(--text-muted)]">
        {emptyText}
      </div>
    );
  }

  const width = 560;
  const height = 210;
  const padTop = 16;
  const padBottom = 32;
  const padLeft = 48;
  const padRight = 14;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVol = Math.max(100, ...buckets.map((b) => b.totalVolumeDisplay));
  const barGap = Math.max(4, Math.min(14, plotW * 0.03));
  const barW = Math.max(8, (plotW - barGap * (buckets.length - 1)) / buckets.length);

  const activeMuscles = [...new Set(buckets.flatMap((b) => Object.keys(b.byMuscle) as MuscleGroup[]))];
  const safeIdx =
    activeIdx !== null && activeIdx < buckets.length ? activeIdx : buckets.length - 1;
  const active = buckets[safeIdx];

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-[var(--text-secondary)]">{active.label}</span>
        <span className="font-num font-semibold text-[var(--text-primary)]">
          {formatNumber(active.totalVolumeDisplay, settings.numeralStyle, { maximumFractionDigits: 0 })}{' '}
          {weightUnit}
        </span>
      </div>

      <div className="w-full overflow-x-auto" dir="ltr">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[280px] select-none"
          role="img"
          aria-label={t('analytics.volumeTitle')}
          onMouseLeave={() => setActiveIdx(null)}
        >
          {[0, 0.5, 1].map((frac) => {
            const val = Math.round(maxVol * frac);
            const y = padTop + plotH - frac * plotH;
            return (
              <g key={frac}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="var(--border-subtle)"
                  strokeDasharray={frac === 0 ? undefined : '3 3'}
                />
                <text
                  x={padLeft - 6}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="var(--text-muted)"
                  fontSize={9.5}
                >
                  {formatNumber(val, settings.numeralStyle)}
                </text>
              </g>
            );
          })}

          {buckets.map((b, idx) => {
            const x = padLeft + idx * (barW + barGap);
            let cursorY = padTop + plotH;
            const entries = (Object.entries(b.byMuscle) as Array<[MuscleGroup, number]>).filter(
              ([, v]) => v > 0
            );
            const isSelected = idx === safeIdx;
            const showLabel =
              buckets.length <= 7 || idx === 0 || idx === buckets.length - 1 || idx % 2 === 0;

            return (
              <g
                key={b.key}
                className="cursor-pointer"
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => setActiveIdx(idx)}
              >
                <rect
                  x={x - 2}
                  y={padTop}
                  width={barW + 4}
                  height={plotH}
                  fill={isSelected ? 'var(--bg-surface-muted)' : 'transparent'}
                  rx={4}
                />
                {entries.map(([muscle, val]) => {
                  const segH = Math.max(2, (val / maxVol) * plotH);
                  cursorY -= segH;
                  return (
                    <rect
                      key={muscle}
                      x={x}
                      y={cursorY}
                      width={barW}
                      height={segH}
                      rx={2}
                      fill={getMuscleColor(muscle)}
                      fillOpacity={isSelected ? 1 : 0.82}
                    />
                  );
                })}
                {showLabel && (
                  <text
                    x={x + barW / 2}
                    y={height - 10}
                    textAnchor="middle"
                    fill="var(--text-muted)"
                    fontSize={9.5}
                  >
                    {b.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {activeMuscles.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)]">
          {activeMuscles.map((muscle) => (
            <span key={muscle} className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: getMuscleColor(muscle) }}
                aria-hidden="true"
              />
              {t(`muscle.${muscle}`)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                       Workout Consistency Heatmap                          */
/* -------------------------------------------------------------------------- */

export interface ConsistencyHeatmapProps {
  cells: readonly HeatmapDayCell[];
  weeks: number;
}

const INTENSITY_CLASSES: Record<HeatmapDayCell['intensity'], string> = {
  0: 'bg-[var(--bg-surface-muted)]',
  1: 'bg-emerald-500/25',
  2: 'bg-emerald-500/50',
  3: 'bg-emerald-500/75',
  4: 'bg-emerald-500',
};

export function ConsistencyHeatmap({ cells, weeks }: ConsistencyHeatmapProps) {
  const { settings, t } = useAppSettings();
  const [selected, setSelected] = useState<HeatmapDayCell | null>(null);

  const columns = useMemo(() => {
    const cols: HeatmapDayCell[][] = [];
    for (let w = 0; w < weeks; w += 1) {
      cols.push(cells.slice(w * 7, w * 7 + 7));
    }
    return cols;
  }, [cells, weeks]);

  const activeCell = selected ?? cells.find((c) => c.isToday) ?? cells[cells.length - 1];

  return (
    <div className="space-y-3">
      {activeCell && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[var(--text-secondary)]">
            {formatCalendarDate(activeCell.dateKey, settings.language, settings.numeralStyle)}
          </span>
          <span className="font-num text-[var(--text-primary)] font-medium">
            {activeCell.sessionCount > 0
              ? `${localizeDigits(activeCell.sessionCount, settings.numeralStyle)} ${t('analytics.sessionsUnit')}${
                  activeCell.totalMinutes > 0
                    ? ` · ${localizeDigits(activeCell.totalMinutes, settings.numeralStyle)} ${t('analytics.minUnit')}`
                    : ''
                }`
              : t('analytics.restDay')}
          </span>
        </div>
      )}

      <div className="overflow-x-auto pb-1">
        <div className="inline-flex gap-1" role="grid" aria-label={t('analytics.heatmapTitle')}>
          {columns.map((col, wIdx) => (
            <div key={wIdx} className="flex flex-col gap-1" role="row">
              {col.map((cell) => {
                const isSelected = selected?.dateKey === cell.dateKey;
                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    role="gridcell"
                    aria-label={`${cell.dateKey}: ${cell.sessionCount}`}
                    onMouseEnter={() => setSelected(cell)}
                    onClick={() => setSelected(cell)}
                    className={`h-3.5 w-3.5 sm:h-4 sm:w-4 rounded-[4px] transition-transform cursor-pointer ${
                      cell.isFuture ? 'opacity-25 bg-[var(--bg-surface-muted)]' : INTENSITY_CLASSES[cell.intensity]
                    } ${cell.isToday ? 'ring-1 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--bg-surface)]' : ''} ${
                      isSelected ? 'scale-110' : 'hover:scale-110'
                    }`}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
        <span>{t('analytics.heatmapLess')}</span>
        <div className="flex items-center gap-1" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((lvl) => (
            <span
              key={lvl}
              className={`h-3 w-3 rounded-[3px] ${INTENSITY_CLASSES[lvl as HeatmapDayCell['intensity']]}`}
            />
          ))}
        </div>
        <span>{t('analytics.heatmapMore')}</span>
      </div>
    </div>
  );
}
