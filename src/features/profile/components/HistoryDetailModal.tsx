import { useAppSettings } from '../../../core/context/AppSettingsContext';
import { localizeDigits } from '../../../core/utils/format';
import { CardDivider, Modal } from '../../../shared/ui';
import { ChallengeSplitChart } from '../../challenges/components/ChallengeSplitChart';
import { formatClockMs } from '../../timer/engine/formatClock';
import { formatCalendarDate } from '../analytics';
import type { UnifiedHistoryItem } from '../types';

export interface HistoryDetailModalProps {
  item: UnifiedHistoryItem | null;
  onClose: () => void;
}

export function HistoryDetailModal({ item, onClose }: HistoryDetailModalProps) {
  const { settings, t } = useAppSettings();

  if (!item) return null;

  const title = item.challengeId
    ? t(`challenge.${item.challengeId}.title`)
    : item.titleBilingual
      ? item.titleBilingual[settings.language]
      : item.timerMode
        ? t(`timer.mode.${item.timerMode}`)
        : t(`history.kind.${item.kind}`);

  const splits =
    item.challengeSplits && item.challengeSplits.length > 0
      ? item.challengeSplits.map((s) => ({
          label: s.label,
          durationMs: s.durationMs,
          reps: s.reps,
        }))
      : item.timerSplits && item.timerSplits.length > 0
        ? item.timerSplits.map((s) => ({
            label: s.label ?? `#${s.index}`,
            durationMs: s.deltaMs,
          }))
        : [];

  return (
    <Modal open={!!item} onClose={onClose} title={title} maxWidthClass="sm:max-w-lg">
      <div className="space-y-4">
        <div className="text-xs text-[var(--text-muted)] flex items-center gap-2">
          <span>{t(`history.kind.${item.kind}`)}</span>
          <span aria-hidden="true">·</span>
          <span>
            {formatCalendarDate(item.endedAt, settings.language, settings.numeralStyle)}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div>
            <div className="text-xs text-[var(--text-muted)]">{t('history.duration')}</div>
            <div dir="ltr" className="font-num text-lg font-bold text-[var(--text-primary)] mt-0.5">
              {formatClockMs(item.totalElapsedMs, settings.numeralStyle, { showTenths: true })}
            </div>
          </div>

          {item.kind === 'challenge' ? (
            <>
              <div>
                <div className="text-xs text-[var(--text-muted)]">{t('history.reps')}</div>
                <div className="font-num text-lg font-bold text-[var(--text-primary)] mt-0.5">
                  {localizeDigits(item.totalReps, settings.numeralStyle)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--text-muted)]">{t('history.units')}</div>
                <div className="font-num text-lg font-bold text-[var(--text-primary)] mt-0.5">
                  {localizeDigits(item.completedUnits, settings.numeralStyle)}/
                  {localizeDigits(item.totalUnits, settings.numeralStyle)}
                </div>
              </div>
            </>
          ) : (
            <div>
              <div className="text-xs text-[var(--text-muted)]">{t('history.rounds')}</div>
              <div className="font-num text-lg font-bold text-[var(--text-primary)] mt-0.5">
                {localizeDigits(item.completedUnits, settings.numeralStyle)}
              </div>
            </div>
          )}
        </div>

        <CardDivider />

        {splits.length > 0 ? (
          <ChallengeSplitChart
            title={
              item.challengeId === 'deck-of-pain'
                ? t('challenges.splitChartTitle')
                : t('history.splitsTitle')
            }
            splits={splits}
          />
        ) : (
          <p className="text-xs text-[var(--text-muted)] py-2">{t('history.noSplits')}</p>
        )}
      </div>
    </Modal>
  );
}
