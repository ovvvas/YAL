import { useMemo, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useAppSettings } from '../../core/context/AppSettingsContext';
import { localizeDigits } from '../../core/utils/format';
import { PageHeader } from '../../shared/layout/PageHeader';
import { Button, Card, Modal, useToast } from '../../shared/ui';
import { ExerciseDetailModal } from '../exercises/ExerciseDetailModal';
import type { Exercise } from '../exercises/types';
import { TimerActiveHud } from '../timer/components/TimerActiveHud';
import { TimerSummaryCard } from '../timer/components/TimerSummaryCard';
import { useWorkoutTimer } from '../timer/hooks/useWorkoutTimer';
import type { TimerSessionResult } from '../timer/engine';
import { appendWorkoutLog } from '../wods/wodRepository';
import { wodToTimerConfig } from '../wods/wodTimerMapper';
import type { Wod, WorkoutLogEntry } from '../wods/types';

interface WodRunnerViewProps {
  wod: Wod;
  source: 'library' | 'quick-generator';
  exercisesById: ReadonlyMap<string, Exercise>;
  ownedEquipmentIds: ReadonlySet<string>;
  onExit: () => void;
}

export function WodRunnerView({
  wod,
  source,
  exercisesById,
  ownedEquipmentIds,
  onExit,
}: WodRunnerViewProps) {
  const { settings, t } = useAppSettings();
  const { showToast } = useToast();
  const lang = settings.language;

  const timerConfig = useMemo(() => wodToTimerConfig(wod), [wod]);
  const loggedRef = useRef(false);
  const [inspectExercise, setInspectExercise] = useState<Exercise | null>(null);
  const [stopConfirmOpen, setStopConfirmOpen] = useState(false);

  const handleComplete = (result: TimerSessionResult) => {
    if (loggedRef.current) return;
    loggedRef.current = true;
    const entry: WorkoutLogEntry = {
      id: `log-${Date.now()}`,
      wodId: wod.id,
      wodTitle: wod.title,
      source,
      category: wod.category,
      difficulty: wod.difficulty,
      format: wod.format,
      startedAt: result.startedAt,
      endedAt: result.endedAt,
      totalElapsedMs: result.totalElapsedMs,
      roundsCompleted: result.roundsCompleted,
      splits: result.splits,
      ...(typeof result.hitTimeCap === 'boolean' ? { hitTimeCap: result.hitTimeCap } : {}),
    };
    void appendWorkoutLog(entry).then(() => {
      showToast(t('wod.loggedToast'), 'success');
    });
  };

  const {
    snapshot,
    wakeLockActive,
    start,
    pause,
    resume,
    reset,
    finish,
    cancel,
    recordSplit,
  } = useWorkoutTimer(timerConfig, { onComplete: handleComplete });

  // Auto-start immediately when launched from "Start Workout"
  const startedOnce = useRef(false);
  if (!startedOnce.current && snapshot.state === 'IDLE') {
    startedOnce.current = true;
    // Defer to microtask so initial render finishes smoothly
    queueMicrotask(() => {
      start();
    });
  }

  const isCompleted = snapshot.state === 'COMPLETED' && snapshot.result !== null;

  const handleRunAgain = () => {
    loggedRef.current = false;
    start();
  };

  const handleRequestStop = () => {
    if (
      snapshot.state === 'COUNTDOWN' ||
      (snapshot.state === 'PAUSED' && snapshot.pausedFrom === 'COUNTDOWN')
    ) {
      cancel();
      onExit();
      return;
    }
    setStopConfirmOpen(true);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={wod.title[lang]}
        subtitle={`${t(`wod.fmt.${wod.format}`)} · ${t(`wod.diff.${wod.difficulty}`)}${wod.roundsLabel ? ` · ${wod.roundsLabel[lang]}` : ''}`}
        action={
          <Button
            variant="ghost"
            size="sm"
            onClick={isCompleted ? onExit : handleRequestStop}
            iconStart={<ArrowLeft className="w-4 h-4 rtl-flip" />}
          >
            {t('wod.runnerBack')}
          </Button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Timer HUD / Summary */}
        <div className="lg:col-span-7">
          {isCompleted && snapshot.result ? (
            <TimerSummaryCard
              result={snapshot.result}
              onRunAgain={handleRunAgain}
              onEditSetup={() => {
                reset();
                onExit();
              }}
            />
          ) : (
            <TimerActiveHud
              snapshot={snapshot}
              wakeLockActive={wakeLockActive}
              onPause={pause}
              onResume={resume}
              onSplit={(label) => void recordSplit(label)}
              onFinish={finish}
              onRequestStop={handleRequestStop}
            />
          )}
        </div>

        {/* Side-by-side workout movement list */}
        <div className="lg:col-span-5">
          <Card padding="none" className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {t('wod.runnerMovements')}
              </h2>
              {wod.roundsLabel && (
                <span className="text-xs text-[var(--text-muted)] font-num">
                  {wod.roundsLabel[lang]}
                </span>
              )}
            </div>
            <ul className="divide-y divide-[var(--border-subtle)]">
              {wod.blocks.map((block, idx) => {
                const ex = exercisesById.get(block.exerciseId);
                const prescription = block.reps
                  ? typeof block.reps === 'number'
                    ? t('wod.repsLabel', {
                        n: localizeDigits(block.reps, settings.numeralStyle),
                      })
                    : localizeDigits(block.reps, settings.numeralStyle)
                  : block.durationSec
                    ? t('wod.secLabel', {
                        n: localizeDigits(block.durationSec, settings.numeralStyle),
                      })
                    : block.distanceMeters
                      ? t('wod.metersLabel', {
                          n: localizeDigits(block.distanceMeters, settings.numeralStyle),
                        })
                      : '';
                return (
                  <li key={`${block.exerciseId}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => ex && setInspectExercise(ex)}
                      className="yal-focus w-full px-5 py-3.5 flex items-center justify-between gap-3 text-start hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                          {ex ? ex.name[lang] : block.exerciseId}
                        </p>
                        {block.notes && (
                          <p className="text-xs text-[var(--text-muted)]">{block.notes[lang]}</p>
                        )}
                      </div>
                      <span className="font-num text-xs font-bold text-[var(--accent)] shrink-0">
                        {prescription}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
      </div>

      {/* Tap-to-inspect exercise form cues during rest */}
      <ExerciseDetailModal
        exercise={inspectExercise}
        ownedEquipmentIds={ownedEquipmentIds}
        onClose={() => setInspectExercise(null)}
        onEdit={() => {}}
        onDelete={() => {}}
      />

      {/* Stop confirmation */}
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
            <Button
              variant="danger"
              onClick={() => {
                setStopConfirmOpen(false);
                cancel();
                onExit();
              }}
            >
              {t('timer.confirmCancelDiscard')}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setStopConfirmOpen(false);
                finish();
              }}
            >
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
