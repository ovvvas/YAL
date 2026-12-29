import { useMemo, useState } from 'react';
import { useAppSettings } from '../../../core/context/AppSettingsContext';
import { formatNumber, localizeDigits } from '../../../core/utils/format';
import type { ProgressDataPoint, ProgressMetric } from '../../profile/types';

export interface ProgressTrendChartProps {
  points: readonly ProgressDataPoint[];
  metric: ProgressMetric;
}

export function ProgressTrendChart({ points, metric }: ProgressTrendChartProps) {
  const { settings, t } = useAppSettings();
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const values = useMemo(
    () =>
      points.map((p) =>
        metric === 'duration' ? p.durationMin : metric === 'count' ? p.count : p.volumeReps
      ),
    [points, metric]
  );

  const maxVal = useMemo(() => {
    const m = Math.max(0, ...values);
    return m > 0 ? m : 1;
  }, [values]);

  const width = 560;
  const height = 190;
  const padTop = 18;
  const padBottom = 30;
  const padX = 28;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const slotW = points.length > 0 ? plotW / points.length : plotW;
  const barW = Math.min(34, Math.max(12, slotW * 0.56));

  const formatValue = (val: number) => {
    if (metric === 'duration') {
      return `${localizeDigits(val, settings.numeralStyle)} ${settings.language === 'fa' ? 'د' : 'm'}`;
    }
    return formatNumber(val, settings.numeralStyle);
  };

  const activePoint = activeIdx !== null ? points[activeIdx] : null;
  const activeVal = activeIdx !== null ? values[activeIdx] : null;

  return (
    <div className="space-y-2">
      <div className="h-5 flex items-center justify-between text-xs text-[var(--text-muted)]">
        {activePoint && activeVal !== null ? (
          <>
            <span className="font-medium text-[var(--text-primary)]">{activePoint.label}</span>
            <span className="font-num font-semibold text-[var(--accent)]">
              {formatValue(activeVal)} · {t(`dash.metric.${metric}`)}
            </span>
          </>
        ) : (
          <span className="opacity-70">{t(`dash.metric.${metric}`)}</span>
        )}
      </div>

      <div className="w-full overflow-x-auto" dir="ltr">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[300px] select-none"
          role="img"
          aria-label={t('dash.progressTitle')}
        >
          {/* Baseline + subtle midline grid */}
          <line
            x1={padX}
            y1={padTop}
            x2={width - padX}
            y2={padTop}
            stroke="var(--border-subtle)"
            strokeDasharray="3 3"
          />
          <line
            x1={padX}
            y1={padTop + plotH / 2}
            x2={width - padX}
            y2={padTop + plotH / 2}
            stroke="var(--border-subtle)"
            strokeDasharray="3 3"
          />
          <line
            x1={padX}
            y1={padTop + plotH}
            x2={width - padX}
            y2={padTop + plotH}
            stroke="var(--border-subtle)"
          />

          {/* Bars */}
          {points.map((pt, idx) => {
            const val = values[idx] ?? 0;
            const barH = val > 0 ? Math.max(6, (val / maxVal) * plotH) : 2;
            const cx = padX + slotW * idx + slotW / 2;
            const x = cx - barW / 2;
            const y = padTop + plotH - barH;
            const isSelected = activeIdx === idx;
            return (
              <g
                key={pt.key}
                className="cursor-pointer"
                onMouseEnter={() => setActiveIdx(idx)}
                onMouseLeave={() => setActiveIdx(null)}
                onClick={() => setActiveIdx(idx === activeIdx ? null : idx)}
              >
                {/* Invisible wider hit zone */}
                <rect x={padX + slotW * idx} y={padTop} width={slotW} height={plotH + 22} fill="transparent" />
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={barH}
                  rx={6}
                  fill={val > 0 ? 'var(--accent)' : 'var(--bg-surface-muted)'}
                  opacity={activeIdx === null || isSelected ? 1 : 0.45}
                />
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  fill="var(--text-muted)"
                  fontSize={10.5}
                >
                  {pt.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
