import { CheckCircle2, Copy, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useAppSettings } from '../../../core/context/AppSettingsContext';
import { localizeDigits } from '../../../core/utils/format';
import { Button, Card, CardDivider, useToast } from '../../../shared/ui';
import {
  formatClockMs,
  formatSplitMs,
  type TimerSessionResult,
} from '../engine';

interface TimerSummaryCardProps {
  result: TimerSessionResult;
  onRunAgain: () => void;
  onEditSetup: () => void;
}

export function TimerSummaryCard({
  result,
  onRunAgain,
  onEditSetup,
}: TimerSummaryCardProps) {
  const { settings, t } = useAppSettings();
  const { showToast } = useToast();

  const totalFormatted = formatClockMs(result.totalElapsedMs, settings.numeralStyle, {
    showTenths: result.mode === 'stopwatch' || result.mode === 'for-time',
  });

  const handleCopySummary = async () => {
    const lines = [
      `${t('brand.name')} — ${t(`timer.mode.${result.mode}`)}`,
      `${t('timer.summary.totalTime')}: ${totalFormatted}`,
      `${t(result.mode === 'interval' ? 'timer.summary.sets' : 'timer.summary.rounds')}: ${localizeDigits(result.roundsCompleted, settings.numeralStyle)}`,
      ...result.splits.map(
        (s) =>
          `${s.label ?? `#${s.index}`}: ${formatSplitMs(s.timestampMs, settings.numeralStyle)} (+${formatSplitMs(s.deltaMs, settings.numeralStyle)})`
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showToast(t('timer.action.copied'), 'success');
    } catch {
      showToast(t('timer.action.copied'), 'info');
    }
  };

  return (
    <Card padding="none" className="overflow-hidden">
      <div className="h-2 w-full bg-[var(--success)]" aria-hidden="true" />
      <div className="p-6 space-y-6">
        <div className="flex flex-col items-center text-center gap-2">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--success-soft)] text-[var(--success)]">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-[var(--text-primary)]">
            {t('timer.summary.title')}
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            {t(`timer.mode.${result.mode}`)}
            {result.mode === 'for-time' && typeof result.hitTimeCap === 'boolean' && (
              <>
                {' · '}
                {result.hitTimeCap ? t('timer.summary.hitCap') : t('timer.summary.underCap')}
              </>
            )}
          </p>
          <div
            dir="ltr"
            className="timer-display font-num text-[var(--text-primary)] pt-2"
          >
            {totalFormatted}
          </div>
        </div>

        <CardDivider />

        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm text-center">
          <div>
            <dt className="text-xs text-[var(--text-muted)]">{t('timer.summary.mode')}</dt>
            <dd className="mt-1 font-semibold text-[var(--text-primary)]">
              {t(`timer.mode.${result.mode}`)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">
              {t(result.mode === 'interval' ? 'timer.summary.sets' : 'timer.summary.rounds')}
            </dt>
            <dd className="mt-1 font-num font-semibold text-[var(--text-primary)]">
              {localizeDigits(result.roundsCompleted, settings.numeralStyle)}
            </dd>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <dt className="text-xs text-[var(--text-muted)]">{t('timer.hud.lapsLogged')}</dt>
            <dd className="mt-1 font-num font-semibold text-[var(--text-primary)]">
              {localizeDigits(result.splits.length, settings.numeralStyle)}
            </dd>
          </div>
        </dl>

        {/* Splits table */}
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            {t('timer.summary.splitsTitle')}
          </h3>
          {result.splits.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">{t('timer.summary.noSplits')}</p>
          ) : (
            <div className="overflow-x-auto rounded-[12px] border border-[var(--border-subtle)]">
              <table className="w-full text-sm">
                <thead className="bg-[var(--bg-surface-muted)] text-[var(--text-muted)] text-xs">
                  <tr>
                    <th className="py-2 px-4 text-start font-medium">
                      {t('timer.hud.splitColIndex')}
                    </th>
                    <th className="py-2 px-4 text-start font-medium">
                      {t('timer.hud.splitColLabel')}
                    </th>
                    <th className="py-2 px-4 text-end font-medium">
                      {t('timer.hud.splitColDelta')}
                    </th>
                    <th className="py-2 px-4 text-end font-medium">
                      {t('timer.hud.splitColTotal')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {result.splits.map((split) => (
                    <tr key={split.index}>
                      <td className="py-2 px-4 font-num text-[var(--text-muted)]">
                        {localizeDigits(split.index, settings.numeralStyle)}
                      </td>
                      <td className="py-2 px-4 font-medium text-[var(--text-primary)]">
                        {split.label ??
                          t('timer.defaultSplitRound', {
                            n: localizeDigits(split.index, settings.numeralStyle),
                          })}
                      </td>
                      <td
                        className="py-2 px-4 text-end font-num text-[var(--text-secondary)]"
                        dir="ltr"
                      >
                        +{formatSplitMs(split.deltaMs, settings.numeralStyle)}
                      </td>
                      <td className="py-2 px-4 text-end font-num font-semibold" dir="ltr">
                        {formatSplitMs(split.timestampMs, settings.numeralStyle)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <Button
            variant="primary"
            onClick={onRunAgain}
            iconStart={<RotateCcw className="w-4 h-4" />}
          >
            {t('timer.action.runAgain')}
          </Button>
          <Button
            variant="secondary"
            onClick={onEditSetup}
            iconStart={<SlidersHorizontal className="w-4 h-4" />}
          >
            {t('timer.action.editSetup')}
          </Button>
          <Button
            variant="ghost"
            onClick={() => void handleCopySummary()}
            iconStart={<Copy className="w-4 h-4" />}
          >
            {t('timer.action.copySummary')}
          </Button>
        </div>
      </div>
    </Card>
  );
}
