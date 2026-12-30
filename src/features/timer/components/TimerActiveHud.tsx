import {
  CheckCircle2,
  Flag,
  Megaphone,
  Pause,
  Play,
  Plus,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { isSpeechSupported } from '../../../core/audio/feedbackService';
import { useAppSettings } from '../../../core/context/AppSettingsContext';
import { cn } from '../../../core/utils/cn';
import { localizeDigits } from '../../../core/utils/format';
import { Button, Card } from '../../../shared/ui';
import {
  formatClockMs,
  formatSplitMs,
  type TimerSnapshot,
} from '../engine';

interface TimerActiveHudProps {
  snapshot: TimerSnapshot;
  wakeLockActive: boolean;
  lastAnnouncement?: string | null;
  voiceEnabled?: boolean;
  onToggleVoice?: (enabled: boolean) => void;
  onPause: () => void;
  onResume: () => void;
  onSplit: (label?: string) => void;
  onFinish: () => void;
  onRequestStop: () => void;
}

export function TimerActiveHud({
  snapshot,
  wakeLockActive,
  lastAnnouncement,
  voiceEnabled,
  onToggleVoice,
  onPause,
  onResume,
  onSplit,
  onFinish,
  onRequestStop,
}: TimerActiveHudProps) {
  const { settings, t, updateSettings } = useAppSettings();
  const speechSupported = isSpeechSupported();

  const isPaused = snapshot.state === 'PAUSED';
  const isCountdown =
    snapshot.state === 'COUNTDOWN' ||
    (snapshot.state === 'PAUSED' && snapshot.pausedFrom === 'COUNTDOWN');

  // Determine high-visibility semantic state band color
  let bandHex = 'var(--accent)';
  let phaseLabel = t('timer.phase.work');
  if (isPaused) {
    bandHex = '#64748B';
    phaseLabel = t('timer.phase.paused');
  } else if (isCountdown) {
    bandHex = '#D97706';
    phaseLabel = t('timer.phase.prep');
  } else if (snapshot.isWarningLast5s) {
    bandHex = '#DC2626';
    phaseLabel = t('timer.phase.warning');
  } else if (snapshot.currentPhase === 'rest') {
    bandHex = '#2563EB';
    phaseLabel = t('timer.phase.rest');
  } else if (snapshot.currentPhase === 'prep') {
    bandHex = '#D97706';
    phaseLabel = t('timer.phase.prep');
  } else {
    bandHex = '#059669';
    phaseLabel =
      snapshot.mode === 'custom' && snapshot.currentBlockLabel
        ? snapshot.currentBlockLabel
        : t('timer.phase.work');
  }

  // Determine primary display clock formatting
  const showTenths = snapshot.mode === 'stopwatch' || snapshot.mode === 'for-time';
  const primaryDisplay = isCountdown
    ? localizeDigits(Math.max(1, Math.ceil(snapshot.leadInRemainingMs / 1000)), settings.numeralStyle)
    : formatClockMs(snapshot.displayMs, settings.numeralStyle, {
        showTenths: showTenths && !isCountdown,
        roundUpSeconds: !showTenths && snapshot.state !== 'COMPLETED',
      });

  const canSplit =
    snapshot.state === 'RUNNING' &&
    (snapshot.mode === 'stopwatch' ||
      snapshot.mode === 'for-time' ||
      snapshot.mode === 'amrap');

  const splitLabel =
    snapshot.mode === 'stopwatch'
      ? t('timer.action.lap')
      : snapshot.mode === 'amrap'
        ? t('timer.action.roundPlusOne')
        : t('timer.action.logRound');

  const handleLogSplit = () => {
    const nextNum = snapshot.splits.length + 1;
    const defaultLabel =
      snapshot.mode === 'stopwatch'
        ? t('timer.defaultSplitLap', { n: localizeDigits(nextNum, settings.numeralStyle) })
        : t('timer.defaultSplitRound', { n: localizeDigits(nextNum, settings.numeralStyle) });
    onSplit(defaultLabel);
  };

  return (
    <div className="space-y-4">
      {/* Main high-contrast HUD card with top semantic band (no thick left border) */}
      <Card padding="none" className="overflow-hidden">
        <div
          aria-hidden="true"
          className={cn(
            'h-2 w-full transition-colors duration-200',
            snapshot.isWarningLast5s && !isPaused && 'animate-yal-warning'
          )}
          style={{ backgroundColor: bandHex }}
        />

        <div className="px-5 py-6 sm:px-8 sm:py-8 space-y-6">
          {/* Quiet HUD metadata row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span
                className="font-bold"
                style={{ color: bandHex }}
              >
                {phaseLabel}
              </span>
              <span className="text-[var(--text-muted)]" aria-hidden="true">·</span>
              <span className="text-[var(--text-secondary)]">
                {t(`timer.mode.${snapshot.mode}`)}
              </span>
              {snapshot.totalRounds > 1 && (
                <>
                  <span className="text-[var(--text-muted)]" aria-hidden="true">·</span>
                  <span className="font-num text-[var(--text-secondary)]">
                    {t('timer.hud.round', {
                      current: localizeDigits(snapshot.currentRound, settings.numeralStyle),
                      total: localizeDigits(snapshot.totalRounds, settings.numeralStyle),
                    })}
                  </span>
                </>
              )}
              {snapshot.totalSets > 1 && (
                <>
                  <span className="text-[var(--text-muted)]" aria-hidden="true">·</span>
                  <span className="font-num text-[var(--text-secondary)]">
                    {t('timer.hud.set', {
                      current: localizeDigits(snapshot.currentSet, settings.numeralStyle),
                      total: localizeDigits(snapshot.totalSets, settings.numeralStyle),
                    })}
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {speechSupported && onToggleVoice && (
                <button
                  type="button"
                  onClick={() => onToggleVoice(!voiceEnabled)}
                  aria-label={voiceEnabled ? t('timer.hud.voiceOn') : t('timer.hud.voiceOff')}
                  className={cn(
                    'yal-focus min-h-[40px] px-3 rounded-[10px] border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors',
                    voiceEnabled && settings.soundEnabled
                      ? 'border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-muted)]'
                  )}
                >
                  <Megaphone className="w-4 h-4" />
                  <span className="whitespace-nowrap hidden sm:inline">
                    {voiceEnabled ? t('timer.hud.voiceOn') : t('timer.hud.voiceOff')}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void updateSettings({ soundEnabled: !settings.soundEnabled })}
                aria-label={settings.soundEnabled ? t('timer.hud.soundOn') : t('timer.hud.soundMuted')}
                className="yal-focus min-h-[40px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                {settings.soundEnabled ? (
                  <Volume2 className="w-4 h-4" />
                ) : (
                  <VolumeX className="w-4 h-4" />
                )}
                <span className="whitespace-nowrap">
                  {settings.soundEnabled ? t('timer.hud.soundOn') : t('timer.hud.soundMuted')}
                </span>
              </button>
            </div>
          </div>

          {/* Live accessible announcement readout */}
          {lastAnnouncement && !isPaused && (
            <p
              aria-live="polite"
              aria-atomic="true"
              className="text-center text-sm font-semibold text-[var(--text-secondary)]"
            >
              {lastAnnouncement}
            </p>
          )}

          {/* Primary glanceable numeric readout — strictly LTR */}
          <div className="text-center py-3 sm:py-6">
            <div
              dir="ltr"
              aria-live="off"
              className={cn(
                'timer-hud-display font-num select-none tracking-tight transition-colors duration-200',
                snapshot.isWarningLast5s && !isPaused && 'animate-yal-warning'
              )}
              style={{
                color: snapshot.isWarningLast5s && !isPaused
                  ? '#DC2626'
                  : isCountdown
                    ? '#D97706'
                    : 'var(--text-primary)',
              }}
            >
              {primaryDisplay}
            </div>

            {/* Secondary readout (next block, AMRAP rounds, or remaining cap) */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-sm text-[var(--text-muted)]">
              {snapshot.mode === 'amrap' && (
                <span className="font-semibold text-[var(--text-primary)] font-num">
                  {t('timer.hud.roundsLogged')}:{' '}
                  {localizeDigits(snapshot.roundsCompleted, settings.numeralStyle)}
                </span>
              )}
              {snapshot.mode === 'stopwatch' && snapshot.splits.length > 0 && (
                <span className="font-semibold text-[var(--text-primary)] font-num">
                  {t('timer.hud.lapsLogged')}:{' '}
                  {localizeDigits(snapshot.splits.length, settings.numeralStyle)}
                </span>
              )}
              {snapshot.mode === 'for-time' && snapshot.remainingMs !== null && !isCountdown && (
                <span className="font-num" dir="ltr">
                  {t('timer.hud.remaining')}:{' '}
                  {formatClockMs(snapshot.remainingMs, settings.numeralStyle, {
                    roundUpSeconds: true,
                  })}
                </span>
              )}
              {!isCountdown && snapshot.totalDurationMs !== null && snapshot.mode !== 'for-time' && (
                <span className="font-num" dir="ltr">
                  {t('timer.hud.elapsed')}:{' '}
                  {formatClockMs(snapshot.elapsedMs, settings.numeralStyle)}
                </span>
              )}
              {snapshot.nextBlock && (
                <span>
                  {t('timer.hud.next')}:{' '}
                  <strong className="font-semibold text-[var(--text-primary)]">
                    {snapshot.nextBlock.type === 'rest'
                      ? t('timer.phase.rest')
                      : snapshot.nextBlock.type === 'prep'
                        ? t('timer.phase.prep')
                        : snapshot.nextBlock.label === 'Work'
                          ? t('timer.phase.work')
                          : snapshot.nextBlock.label}
                  </strong>{' '}
                  <span className="font-num" dir="ltr">
                    ({formatClockMs(snapshot.nextBlock.durationMs, settings.numeralStyle)})
                  </span>
                </span>
              )}
            </div>
          </div>

          {/* Bounded mode progress bar */}
          {snapshot.totalDurationMs !== null && (
            <div className="h-2 w-full rounded-full bg-[var(--bg-surface-muted)] overflow-hidden">
              <div
                className="h-full rounded-full transition-[width] duration-150 ease-linear"
                style={{
                  width: `${Math.min(100, snapshot.progress * 100)}%`,
                  backgroundColor: bandHex,
                }}
              />
            </div>
          )}

          {/* Large tap target for Lap / Round +1 */}
          {canSplit && (
            <button
              type="button"
              onClick={handleLogSplit}
              className="yal-focus w-full min-h-[76px] sm:min-h-[84px] rounded-[16px] bg-[var(--accent)] text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)] active:scale-[0.985] transition-all flex items-center justify-center gap-3 text-xl font-bold shadow-sm cursor-pointer"
            >
              {snapshot.mode === 'amrap' ? (
                <Plus className="w-6 h-6" strokeWidth={2.6} />
              ) : (
                <Flag className="w-6 h-6" strokeWidth={2.2} />
              )}
              <span>{splitLabel}</span>
            </button>
          )}

          {/* Core playback controls */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {isPaused ? (
              <Button
                variant="primary"
                size="lg"
                onClick={onResume}
                iconStart={<Play className="w-5 h-5" />}
              >
                {t('timer.action.resume')}
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="lg"
                onClick={onPause}
                iconStart={<Pause className="w-5 h-5" />}
              >
                {t('timer.action.pause')}
              </Button>
            )}

            {!isCountdown && (
              <Button
                variant={snapshot.mode === 'for-time' ? 'primary' : 'secondary'}
                size="lg"
                onClick={onFinish}
                iconStart={<CheckCircle2 className="w-5 h-5" />}
              >
                {t('timer.action.finish')}
              </Button>
            )}

            <Button
              variant="danger"
              size="lg"
              onClick={onRequestStop}
              iconStart={<Square className="w-4 h-4" />}
              className={cn(isCountdown && 'col-span-1 sm:col-span-2')}
            >
              {t('timer.action.cancel')}
            </Button>
          </div>

          {wakeLockActive && (
            <p className="text-center text-xs text-[var(--text-muted)]">
              {t('timer.hud.wakeLockActive')}
            </p>
          )}
        </div>
      </Card>

      {/* Live splits / laps table */}
      {snapshot.splits.length > 0 && (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto max-h-64 overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="bg-[var(--bg-surface-muted)] text-[var(--text-muted)] text-xs sticky top-0">
                <tr>
                  <th className="py-2.5 px-4 text-start font-medium">
                    {t('timer.hud.splitColIndex')}
                  </th>
                  <th className="py-2.5 px-4 text-start font-medium">
                    {t('timer.hud.splitColLabel')}
                  </th>
                  <th className="py-2.5 px-4 text-end font-medium">
                    {t('timer.hud.splitColDelta')}
                  </th>
                  <th className="py-2.5 px-4 text-end font-medium">
                    {t('timer.hud.splitColTotal')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {[...snapshot.splits].reverse().map((split) => (
                  <tr key={split.index} className="text-[var(--text-primary)]">
                    <td className="py-2.5 px-4 font-num text-[var(--text-muted)]">
                      {localizeDigits(split.index, settings.numeralStyle)}
                    </td>
                    <td className="py-2.5 px-4 font-medium">
                      {split.label ??
                        t('timer.defaultSplitRound', {
                          n: localizeDigits(split.index, settings.numeralStyle),
                        })}
                    </td>
                    <td className="py-2.5 px-4 text-end font-num text-[var(--text-secondary)]" dir="ltr">
                      +{formatSplitMs(split.deltaMs, settings.numeralStyle)}
                    </td>
                    <td className="py-2.5 px-4 text-end font-num font-semibold" dir="ltr">
                      {formatSplitMs(split.timestampMs, settings.numeralStyle)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
