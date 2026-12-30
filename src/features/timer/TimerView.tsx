import { useMemo, useState } from 'react';
import { Settings } from 'lucide-react';
import { useAppSettings } from '../../core/context/AppSettingsContext';
import type { NavRoute } from '../../core/types';
import { cn } from '../../core/utils/cn';
import { PageHeader } from '../../shared/layout/PageHeader';
import { Button, Modal } from '../../shared/ui';
import { appendTimerLog } from '../profile/profileRepository';
import { TimerActiveHud } from './components/TimerActiveHud';
import { TimerConfigPanel } from './components/TimerConfigPanel';
import { TimerSummaryCard } from './components/TimerSummaryCard';
import type { TimerConfig, TimerMode } from './engine';
import { useWorkoutTimer } from './hooks/useWorkoutTimer';

const TIMER_MODES: readonly TimerMode[] = [
  'stopwatch',
  'countdown',
  'for-time',
  'amrap',
  'emom',
  'tabata',
  'interval',
  'custom',
];

function createDefaultConfigs(): Record<TimerMode, TimerConfig> {
  return {
    stopwatch: { mode: 'stopwatch' },
    countdown: { mode: 'countdown', durationSec: 300 },
    'for-time': { mode: 'for-time', timeCapSec: 600 },
    amrap: { mode: 'amrap', durationSec: 720 },
    emom: { mode: 'emom', intervalSec: 60, rounds: 10 },
    tabata: {
      mode: 'tabata',
      workSec: 20,
      restSec: 10,
      rounds: 8,
      sets: 1,
      restBetweenSetsSec: 60,
    },
    interval: {
      mode: 'interval',
      workSec: 40,
      restSec: 20,
      sets: 5,
    },
    custom: {
      mode: 'custom',
      blocks: [
        { id: 'init-1', label: 'Warmup', type: 'prep', durationSec: 15 },
        { id: 'init-2', label: 'Work', type: 'work', durationSec: 40 },
        { id: 'init-3', label: 'Rest', type: 'rest', durationSec: 20 },
      ],
    },
  };
}

export function TimerView({ onNavigate }: { onNavigate: (route: NavRoute) => void }) {
  const { settings, t } = useAppSettings();
  const [selectedMode, setSelectedMode] = useState<TimerMode>('amrap');
  const [configs, setConfigs] = useState<Record<TimerMode, TimerConfig>>(createDefaultConfigs);
  const [leadInEnabled, setLeadInEnabled] = useState<boolean>(
    () => settings.countdownLeadInSeconds > 0
  );
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);
  const [stopConfirmOpen, setStopConfirmOpen] = useState(false);

  const activeConfig = useMemo(() => configs[selectedMode], [configs, selectedMode]);
  const effectiveLeadInSec = leadInEnabled
    ? Math.max(3, settings.countdownLeadInSeconds)
    : 0;

  const {
    snapshot,
    wakeLockActive,
    lastAnnouncement,
    start,
    pause,
    resume,
    reset,
    finish,
    cancel,
    recordSplit,
  } = useWorkoutTimer(activeConfig, {
    leadInSec: effectiveLeadInSec,
    voiceAnnouncements: voiceEnabled,
    onComplete: (result) => {
      if (result.totalElapsedMs < 1000) return;
      void appendTimerLog({
        id: `timer-${Date.now()}`,
        mode: result.mode,
        startedAt: result.startedAt,
        endedAt: result.endedAt,
        totalElapsedMs: result.totalElapsedMs,
        roundsCompleted: result.roundsCompleted,
        splits: result.splits,
        hitTimeCap: result.hitTimeCap,
      });
    },
  });

  const isRunningOrPaused =
    snapshot.state === 'COUNTDOWN' ||
    snapshot.state === 'RUNNING' ||
    snapshot.state === 'PAUSED';

  const isCompleted = snapshot.state === 'COMPLETED' && snapshot.result !== null;

  const updateCurrentConfig = (next: TimerConfig) => {
    setConfigs((prev) => ({ ...prev, [next.mode]: next }));
  };

  const handleModeSelect = (mode: TimerMode) => {
    if (mode === selectedMode) return;
    setSelectedMode(mode);
    reset();
  };

  const handleRequestStop = () => {
    if (snapshot.state === 'COUNTDOWN' || (snapshot.state === 'PAUSED' && snapshot.pausedFrom === 'COUNTDOWN')) {
      cancel();
      reset();
      return;
    }
    setStopConfirmOpen(true);
  };

  const handleDiscardRun = () => {
    setStopConfirmOpen(false);
    cancel();
    reset();
  };

  const handleFinishFromDialog = () => {
    setStopConfirmOpen(false);
    finish();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('timer.title')}
        subtitle={isRunningOrPaused ? undefined : t('timer.subtitle')}
        action={
          !isRunningOrPaused ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onNavigate('settings')}
              iconStart={<Settings className="w-4 h-4" />}
            >
              {t('timer.settingsShortcut')}
            </Button>
          ) : undefined
        }
      />

      {/* Mode switcher bar (hidden during active HUD for distraction-free visibility) */}
      {!isRunningOrPaused && !isCompleted && (
        <div
          role="tablist"
          aria-label={t('timer.title')}
          className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1"
        >
          {TIMER_MODES.map((mode) => {
            const active = mode === selectedMode;
            return (
              <button
                key={mode}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleModeSelect(mode)}
                className={cn(
                  'yal-focus min-h-[42px] px-4 rounded-[12px] text-sm font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer',
                  active
                    ? 'bg-[var(--accent)] text-[var(--accent-foreground)] border-transparent shadow-sm'
                    : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                )}
              >
                {t(`timer.mode.${mode}`)}
              </button>
            );
          })}
        </div>
      )}

      {/* Main content switches cleanly between Config, Active HUD, and Summary */}
      {isRunningOrPaused ? (
        <TimerActiveHud
          snapshot={snapshot}
          wakeLockActive={wakeLockActive}
          lastAnnouncement={lastAnnouncement}
          voiceEnabled={voiceEnabled}
          onToggleVoice={setVoiceEnabled}
          onPause={pause}
          onResume={resume}
          onSplit={(label) => void recordSplit(label)}
          onFinish={finish}
          onRequestStop={handleRequestStop}
        />
      ) : isCompleted && snapshot.result ? (
        <TimerSummaryCard
          result={snapshot.result}
          onRunAgain={start}
          onEditSetup={reset}
        />
      ) : (
        <TimerConfigPanel
          config={activeConfig}
          leadInEnabled={leadInEnabled}
          leadInSec={effectiveLeadInSec}
          voiceEnabled={voiceEnabled}
          onToggleLeadIn={setLeadInEnabled}
          onToggleVoice={setVoiceEnabled}
          onChange={updateCurrentConfig}
          onStart={start}
        />
      )}

      {/* Confirmation dialog before discarding an active workout */}
      <Modal
        open={stopConfirmOpen}
        onClose={() => setStopConfirmOpen(false)}
        title={t('timer.confirmCancelTitle')}
        maxWidthClass="sm:max-w-sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setStopConfirmOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" onClick={handleDiscardRun}>
              {t('timer.confirmCancelDiscard')}
            </Button>
            <Button variant="primary" onClick={handleFinishFromDialog}>
              {t('timer.confirmCancelFinish')}
            </Button>
          </>
        }
      >
        <p className="leading-relaxed">{t('timer.confirmCancelBody')}</p>
      </Modal>
    </div>
  );
}
