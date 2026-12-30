import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  FastForward,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Square,
  Timer,
} from 'lucide-react';
import {
  playCueBeep,
  speakExerciseAnnouncement,
  triggerHaptic,
  wakeLockService,
} from '../../../core/audio/feedbackService';
import { useAppSettings } from '../../../core/context/AppSettingsContext';
import { cn } from '../../../core/utils/cn';
import { localizeDigits } from '../../../core/utils/format';
import {
  Button,
  Card,
  CardDivider,
  Modal,
  SegmentedControl,
  useToast,
} from '../../../shared/ui';
import type { Exercise } from '../../exercises/types';
import { formatClockMs } from '../../timer/engine/formatClock';
import type { CountdownConfig } from '../../timer/engine/types';
import { useWorkoutTimer } from '../../timer/hooks/useWorkoutTimer';
import {
  computeChallengeTotals,
  flattenDaySteps,
  getAll30DayPlans,
  getDayTotals,
  getScaledDayPlan,
  isPlankExercise,
  isPushUpExercise,
  type IranianBlockPhase,
  type IranianPlanSlot,
  type IranianScalingLevel,
  type IranianStepItem,
  type ScaledIranianDay,
} from '../engines/iranianPushupChallenge';
import {
  appendChallengeLog,
  loadIranian30dProgress,
  resetIranian30dProgress,
  saveIranian30dProgress,
} from '../storage/challengeRepository';
import { StepChallengeRunner } from './StepChallengeRunner';

export interface IranianPushupChallengeProps {
  exercises: readonly Exercise[];
  onBack: () => void;
  onLogged?: () => void;
}

const WEEK_GROUPS = [
  { week: 1, key: 'challenge.iranian.week1' },
  { week: 2, key: 'challenge.iranian.week2' },
  { week: 3, key: 'challenge.iranian.week3' },
  { week: 4, key: 'challenge.iranian.week4' },
  { week: 5, key: 'challenge.iranian.week5' },
] as const;

function formatDurationShort(totalSec: number, numeralStyle: 'en' | 'fa'): string {
  if (totalSec < 60) {
    return `${localizeDigits(totalSec, numeralStyle)}s`;
  }
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (secs === 0) {
    return `${localizeDigits(mins, numeralStyle)}m`;
  }
  return `${localizeDigits(mins, numeralStyle)}m ${localizeDigits(secs, numeralStyle)}s`;
}

export function IranianPushupChallenge({
  exercises,
  onBack,
  onLogged,
}: IranianPushupChallengeProps) {
  const { settings, t } = useAppSettings();
  const { showToast } = useToast();
  const lang = settings.language;

  const [mode, setMode] = useState<'30day' | 'classic'>('30day');
  const [level, setLevel] = useState<IranianScalingLevel>('intermediate');
  const [completedDays, setCompletedDays] = useState<number[]>([]);
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [loaded, setLoaded] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  // Active day runner state
  const [runPhase, setRunPhase] = useState<'plan' | 'active' | 'summary'>('plan');
  const [runSteps, setRunSteps] = useState<IranianStepItem[]>([]);
  const [runDayPlan, setRunDayPlan] = useState<ScaledIranianDay | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [timerMode, setTimerMode] = useState<'none' | 'plank' | 'rest'>('none');
  const [timerDurationSec, setTimerDurationSec] = useState(20);
  const [summaryReps, setSummaryReps] = useState(0);
  const [summaryPlankSec, setSummaryPlankSec] = useState(0);

  const startedAtIsoRef = useRef('');
  const clockStartMsRef = useRef(0);
  const accumulatedMsRef = useRef(0);
  const lastResumeTsRef = useRef<number | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const exerciseMap = useMemo(() => {
    const map = new Map<string, Exercise>();
    exercises.forEach((ex) => map.set(ex.id, ex));
    return map;
  }, [exercises]);

  // Strict filtered exercise list for defensive safety inside UI too
  const allowedChallengeExercises = useMemo(
    () => exercises.filter((ex) => isPushUpExercise(ex) || isPlankExercise(ex)),
    [exercises]
  );

  useEffect(() => {
    let active = true;
    void loadIranian30dProgress().then((stored) => {
      if (!active) return;
      setLevel(stored.level);
      setCompletedDays(stored.completedDays);
      setSelectedDay(stored.selectedDay);
      setLoaded(true);
    });
    return () => {
      active = false;
      void wakeLockService.release();
    };
  }, []);

  const persistProgress = useCallback(
    async (nextLevel: IranianScalingLevel, nextDays: number[], nextDay: number) => {
      setLevel(nextLevel);
      setCompletedDays(nextDays);
      setSelectedDay(nextDay);
      await saveIranian30dProgress({
        level: nextLevel,
        completedDays: nextDays,
        selectedDay: nextDay,
      });
    },
    []
  );

  const allPlans = useMemo(() => getAll30DayPlans(level), [level]);
  const selectedPlan = useMemo(
    () => getScaledDayPlan(selectedDay, level),
    [selectedDay, level]
  );
  const selectedTotals = useMemo(() => getDayTotals(selectedPlan), [selectedPlan]);
  const overallTotals = useMemo(
    () => computeChallengeTotals(completedDays, level),
    [completedDays, level]
  );
  const completedSet = useMemo(() => new Set(completedDays), [completedDays]);

  const getExerciseName = useCallback(
    (id: string) => exerciseMap.get(id)?.name[lang] ?? id,
    [exerciseMap, lang]
  );

  const getExerciseCue = useCallback(
    (id: string) => exerciseMap.get(id)?.description[lang] ?? '',
    [exerciseMap, lang]
  );

  const currentElapsedNow = () =>
    lastResumeTsRef.current !== null
      ? accumulatedMsRef.current + Math.max(0, performance.now() - lastResumeTsRef.current)
      : accumulatedMsRef.current;

  const finishDayRun = useCallback(
    async (plan: ScaledIranianDay, finalMs: number, completedCount: number, totalCount: number) => {
      lastResumeTsRef.current = null;
      accumulatedMsRef.current = finalMs;
      setElapsedMs(finalMs);
      setTimerMode('none');
      setRunPhase('summary');
      void wakeLockService.release();
      playCueBeep('complete', settingsRef.current);
      triggerHaptic('success', settingsRef.current);

      const totals = getDayTotals(plan);
      setSummaryReps(totals.totalPushUpReps);
      setSummaryPlankSec(totals.totalPlankSec);

      const nextCompleted = completedDays.includes(plan.day)
        ? completedDays
        : [...completedDays, plan.day].sort((a, b) => a - b);
      await persistProgress(level, nextCompleted, plan.day);

      await appendChallengeLog({
        id: `persian-push-up-d${plan.day}-${Date.now()}`,
        challengeId: 'persian-push-up',
        startedAt: startedAtIsoRef.current || new Date().toISOString(),
        endedAt: new Date().toISOString(),
        totalElapsedMs: finalMs,
        totalReps: totals.totalPushUpReps,
        completedUnits: completedCount,
        totalUnits: totalCount,
        splits: [
          {
            label: `${t('challenge.iranian.dayLabel', { n: plan.day })} (${level})`,
            durationMs: finalMs,
            reps: totals.totalPushUpReps,
            timestampMs: finalMs,
          },
        ],
        metrics: {
          day: plan.day,
          level,
          plankSeconds: totals.totalPlankSec,
        },
      });
      showToast(
        t('challenge.iranian.dayDoneToast', {
          n: localizeDigits(plan.day, settings.numeralStyle),
        }),
        'success'
      );
      onLogged?.();
    },
    [completedDays, level, onLogged, persistProgress, settings.numeralStyle, showToast, t]
  );

  const announceStepExercise = useCallback(
    (step: IranianStepItem | undefined) => {
      if (!step) return;
      const ex = exerciseMap.get(step.exerciseId);
      if (!ex) return;
      const extra =
        step.kind === 'plank'
          ? {
              en: `Hold ${step.holdSec ?? 0} seconds`,
              fa: `${step.holdSec ?? 0} ثانیه نگه دار`,
            }
          : {
              en: `${step.reps ?? 0} reps`,
              fa: `${step.reps ?? 0} تکرار`,
            };
      speakExerciseAnnouncement(ex.name, settingsRef.current.voiceLanguage, settingsRef.current, extra);
    },
    [exerciseMap]
  );

  const advanceStep = useCallback(
    (skipRest = false) => {
      const step = runSteps[stepIndex];
      if (!step || !runDayPlan) return;

      const nextIndex = stepIndex + 1;
      if (nextIndex >= runSteps.length) {
        void finishDayRun(runDayPlan, currentElapsedNow(), runSteps.length, runSteps.length);
        return;
      }

      if (!skipRest && step.restSec > 0) {
        setStepIndex(nextIndex);
        setTimerDurationSec(step.restSec);
        setTimerMode('rest');
      } else {
        setStepIndex(nextIndex);
        setTimerMode('none');
        announceStepExercise(runSteps[nextIndex]);
      }
    },
    [announceStepExercise, finishDayRun, runDayPlan, runSteps, stepIndex]
  );

  const countdownConfig = useMemo<CountdownConfig>(
    () => ({ mode: 'countdown', durationSec: Math.max(1, timerDurationSec) }),
    [timerDurationSec]
  );

  const stepTimer = useWorkoutTimer(countdownConfig, {
    leadInSec: 0,
    onComplete: () => {
      if (timerMode === 'plank') {
        setTimerMode('none');
        advanceStep(false);
      } else if (timerMode === 'rest') {
        setTimerMode('none');
        announceStepExercise(runSteps[stepIndex]);
      }
    },
  });

  useEffect(() => {
    if (timerMode === 'none') return;
    const id = window.setTimeout(() => {
      stepTimer.start();
    }, 30);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerMode, timerDurationSec]);

  useEffect(() => {
    if (runPhase !== 'active' || isPaused) return;
    let rafId = 0;
    let lastEmit = 0;
    const loop = (now: number) => {
      if (now - lastEmit >= 100) {
        lastEmit = now;
        setElapsedMs(currentElapsedNow());
      }
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [runPhase, isPaused]);

  const handleStartDay = (plan: ScaledIranianDay) => {
    const steps = flattenDaySteps(plan);
    setRunDayPlan(plan);
    setRunSteps(steps);
    setStepIndex(0);
    setElapsedMs(0);
    setIsPaused(false);
    setTimerMode('none');
    accumulatedMsRef.current = 0;
    clockStartMsRef.current = performance.now();
    lastResumeTsRef.current = clockStartMsRef.current;
    startedAtIsoRef.current = new Date().toISOString();
    setRunPhase('active');
    playCueBeep('go', settings);
    triggerHaptic('medium', settings);
    announceStepExercise(steps[0]);
    if (settings.keepScreenAwake) {
      void wakeLockService.acquire();
    }
  };

  const handleTogglePause = () => {
    if (isPaused) {
      lastResumeTsRef.current = performance.now();
      if (timerMode !== 'none') stepTimer.resume();
      setIsPaused(false);
    } else {
      accumulatedMsRef.current = currentElapsedNow();
      lastResumeTsRef.current = null;
      if (timerMode !== 'none') stepTimer.pause();
      setElapsedMs(accumulatedMsRef.current);
      setIsPaused(true);
    }
  };

  const handleToggleDayDone = async (day: number) => {
    const exists = completedDays.includes(day);
    const next = exists
      ? completedDays.filter((d) => d !== day)
      : [...completedDays, day].sort((a, b) => a - b);
    await persistProgress(level, next, selectedDay);
    if (!exists) {
      showToast(
        t('challenge.iranian.dayDoneToast', {
          n: localizeDigits(day, settings.numeralStyle),
        }),
        'success'
      );
    }
  };

  const handleConfirmReset = async () => {
    const fresh = await resetIranian30dProgress(level);
    setCompletedDays(fresh.completedDays);
    setSelectedDay(fresh.selectedDay);
    setResetOpen(false);
  };

  if (mode === 'classic') {
    return (
      <div className="space-y-4">
        <div className="max-w-md">
          <SegmentedControl<'30day' | 'classic'>
            ariaLabel={t('challenge.persian-push-up.title')}
            value={mode}
            onChange={(next) => {
              void wakeLockService.release();
              setMode(next);
            }}
            fullWidth
            options={[
              { value: '30day', label: t('challenge.iranian.mode30Day') },
              { value: 'classic', label: t('challenge.iranian.modeClassic') },
            ]}
          />
        </div>
        <StepChallengeRunner
          challengeId="persian-push-up"
          exercises={allowedChallengeExercises}
          onBack={onBack}
          onLogged={onLogged}
        />
      </div>
    );
  }

  const currentStep = runSteps[stepIndex] ?? null;
  const runProgressPct =
    runSteps.length > 0 ? Math.round((stepIndex / runSteps.length) * 100) : 0;
  const overallPct = Math.round((overallTotals.completedCount / 30) * 100);

  const renderSlotRow = (slot: IranianPlanSlot, key: string) => {
    const isPlank = slot.kind === 'plank';
    const qtyText = isPlank
      ? `${localizeDigits(slot.sets, settings.numeralStyle)} × ${localizeDigits(slot.holdSec ?? 0, settings.numeralStyle)}${t('challenges.secUnit')}${slot.perSide ? ` (${t('challenge.iranian.perSide')})` : ''}`
      : `${localizeDigits(slot.sets, settings.numeralStyle)} × ${localizeDigits(slot.reps ?? 0, settings.numeralStyle)} ${t('challenges.repsUnit')}`;

    return (
      <div
        key={key}
        className="flex items-center justify-between gap-3 py-2.5 border-b border-[var(--border-subtle)] last:border-b-0"
      >
        <div className="min-w-0">
          <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
            {getExerciseName(slot.exerciseId)}
          </div>
          <div className="text-xs text-[var(--text-muted)] mt-0.5 flex flex-wrap items-center gap-2">
            <span>{isPlank ? t('challenge.iranian.plankOnlyHint') : t('challenge.iranian.pushupOnlyHint')}</span>
            {slot.restSec > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-num">
                  {t('challenge.iranian.restLabel', {
                    s: localizeDigits(slot.restSec, settings.numeralStyle),
                  })}
                </span>
              </>
            )}
          </div>
        </div>
        <div className="text-end shrink-0">
          <div className="font-num text-sm font-semibold text-[var(--accent)] whitespace-nowrap">
            {qtyText}
          </div>
        </div>
      </div>
    );
  };

  const renderPhaseBlock = (phase: IranianBlockPhase, slots: readonly IranianPlanSlot[]) => (
    <div className="space-y-1">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
        {t(`challenge.iranian.phase.${phase}`)}
      </h4>
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/50 px-3.5">
        {slots.map((slot, i) => renderSlotRow(slot, `${phase}-${i}-${slot.exerciseId}`))}
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Top navigation & mode switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            stepTimer.reset();
            void wakeLockService.release();
            if (runPhase === 'active') {
              setRunPhase('plan');
            } else {
              onBack();
            }
          }}
          iconStart={<ArrowLeft className="w-4 h-4 rtl-flip" />}
        >
          {runPhase === 'active'
            ? t('challenge.iranian.backToPlan')
            : t('challenges.backToList')}
        </Button>

        {runPhase === 'plan' && (
          <div className="w-full sm:w-auto sm:min-w-[260px]">
            <SegmentedControl<'30day' | 'classic'>
              ariaLabel={t('challenge.persian-push-up.title')}
              value={mode}
              onChange={setMode}
              fullWidth
              options={[
                { value: '30day', label: t('challenge.iranian.mode30Day') },
                { value: 'classic', label: t('challenge.iranian.modeClassic') },
              ]}
            />
          </div>
        )}
      </div>

      {runPhase === 'plan' && (
        <>
          {/* Header card */}
          <Card className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                    <Shield className="w-5 h-5" />
                  </div>
                  <h2 className="text-xl font-bold text-[var(--text-primary)]">
                    {t('challenge.persian-push-up.title')}
                  </h2>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed pt-1">
                  {t('challenge.iranian.strictBadge')}
                </p>
              </div>
              {completedDays.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setResetOpen(true)}
                  iconStart={<RotateCcw className="w-3.5 h-3.5" />}
                >
                  {t('challenge.iranian.resetProgress')}
                </Button>
              )}
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                {t('challenge.iranian.levelLabel')}
              </span>
              <SegmentedControl<IranianScalingLevel>
                ariaLabel={t('challenge.iranian.levelLabel')}
                value={level}
                fullWidth
                onChange={(next) => {
                  void persistProgress(next, completedDays, selectedDay);
                }}
                options={[
                  { value: 'beginner', label: t('challenge.iranian.level.beginner') },
                  { value: 'intermediate', label: t('challenge.iranian.level.intermediate') },
                  { value: 'advanced', label: t('challenge.iranian.level.advanced') },
                ]}
              />
            </div>

            <CardDivider />

            {/* Compact progress bar & stats */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--text-primary)]">
                  {t('challenge.iranian.progressTitle')}:{' '}
                  <span className="font-num text-[var(--accent)]">
                    {t('challenge.iranian.daysCompleted', {
                      done: localizeDigits(overallTotals.completedCount, settings.numeralStyle),
                      total: localizeDigits(30, settings.numeralStyle),
                    })}
                  </span>
                </span>
                <div className="flex items-center gap-3 text-[var(--text-muted)]">
                  <span className="font-num">
                    {t('challenge.iranian.totalPushups')}:{' '}
                    <strong className="text-[var(--text-primary)]">
                      {localizeDigits(overallTotals.totalPushUpReps, settings.numeralStyle)}
                    </strong>
                  </span>
                  <span className="font-num">
                    {t('challenge.iranian.totalPlankTime')}:{' '}
                    <strong className="text-[var(--text-primary)]">
                      {formatDurationShort(overallTotals.totalPlankSec, settings.numeralStyle)}
                    </strong>
                  </span>
                </div>
              </div>
              <div className="h-2 w-full rounded-full bg-[var(--bg-surface-muted)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                  style={{ width: `${loaded ? overallPct : 0}%` }}
                />
              </div>
            </div>
          </Card>

          {/* Selected Day Detailed Plan */}
          <Card className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--accent)]">
                  <span>
                    {t('challenge.iranian.dayLabel', {
                      n: localizeDigits(selectedPlan.day, settings.numeralStyle),
                    })}
                  </span>
                  {selectedPlan.isRecovery && (
                    <span className="text-[var(--text-muted)]">
                      · {t('challenge.iranian.recoveryTag')}
                    </span>
                  )}
                  {selectedPlan.isFinale && (
                    <span className="font-bold">
                      · {t('challenge.iranian.finaleTag')}
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-bold text-[var(--text-primary)]">
                  {selectedPlan.title[lang]}
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  {selectedPlan.focus[lang]}
                </p>
              </div>
              <div className="text-end text-xs text-[var(--text-muted)] font-num space-y-0.5 shrink-0">
                <div>
                  {localizeDigits(selectedTotals.totalPushUpReps, settings.numeralStyle)}{' '}
                  {t('challenges.repsUnit')}
                </div>
                <div>
                  {formatDurationShort(selectedTotals.totalPlankSec, settings.numeralStyle)}{' '}
                  {t('challenges.plankHold')}
                </div>
              </div>
            </div>

            <div className="space-y-3">
              {renderPhaseBlock('warmup', selectedPlan.warmup)}
              {renderPhaseBlock('main', selectedPlan.main)}
              {renderPhaseBlock('finisher', selectedPlan.finisher)}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <Button
                variant="primary"
                size="lg"
                fullWidth
                iconStart={<Play className="w-4 h-4" />}
                onClick={() => handleStartDay(selectedPlan)}
              >
                {t('challenge.iranian.startDay', {
                  n: localizeDigits(selectedPlan.day, settings.numeralStyle),
                })}
              </Button>
              <Button
                variant="secondary"
                size="lg"
                onClick={() => void handleToggleDayDone(selectedPlan.day)}
                iconStart={<Check className="w-4 h-4" />}
              >
                {completedSet.has(selectedPlan.day)
                  ? t('challenge.iranian.markUndone')
                  : t('challenge.iranian.markDone')}
              </Button>
            </div>
          </Card>

          {/* 30-Day Progressive Schedule Grid */}
          <div className="space-y-4">
            {WEEK_GROUPS.map(({ week, key }) => {
              const weekDays = allPlans.filter((p) => p.week === week);
              return (
                <section key={week} className="space-y-2.5">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    {t(key)}
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                    {weekDays.map((plan) => {
                      const done = completedSet.has(plan.day);
                      const isSelected = selectedDay === plan.day;
                      const totals = getDayTotals(plan);
                      return (
                        <button
                          key={plan.day}
                          type="button"
                          onClick={() => {
                            void persistProgress(level, completedDays, plan.day);
                          }}
                          className={cn(
                            'yal-focus text-start rounded-xl border p-3 transition-colors cursor-pointer flex flex-col justify-between gap-2 min-h-[86px]',
                            isSelected
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                              : done
                                ? 'border-[var(--success)]/50 bg-[var(--bg-surface)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                          )}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-num text-xs font-bold text-[var(--text-primary)]">
                              {t('challenge.iranian.dayLabel', {
                                n: localizeDigits(plan.day, settings.numeralStyle),
                              })}
                            </span>
                            {done && (
                              <CheckCircle2 className="w-4 h-4 text-[var(--success)] shrink-0" />
                            )}
                          </div>
                          <div>
                            <div className="text-[11px] font-medium text-[var(--text-primary)] line-clamp-1">
                              {plan.title[lang]}
                            </div>
                            <div className="font-num text-[10px] text-[var(--text-muted)] mt-0.5">
                              {localizeDigits(totals.totalPushUpReps, settings.numeralStyle)} ·{' '}
                              {formatDurationShort(totals.totalPlankSec, settings.numeralStyle)}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}

      {/* Active Guided Workout Runner */}
      {runPhase === 'active' && runDayPlan && currentStep && (
        <div className="space-y-4">
          <Card className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-xs text-[var(--text-muted)]">{t('challenges.elapsed')}</div>
                <div dir="ltr" className="font-num text-2xl font-bold text-[var(--text-primary)]">
                  {formatClockMs(elapsedMs, settings.numeralStyle, { showTenths: true })}
                </div>
              </div>
              <div className="text-center">
                <div className="text-xs text-[var(--text-muted)]">
                  {t(`challenge.iranian.phase.${currentStep.phase}`)}
                </div>
                <div className="font-num text-sm font-semibold text-[var(--accent)]">
                  {t('challenge.iranian.stepProgress', {
                    a: localizeDigits(stepIndex + 1, settings.numeralStyle),
                    b: localizeDigits(runSteps.length, settings.numeralStyle),
                  })}
                </div>
              </div>
              <div className="text-end">
                <div className="text-xs text-[var(--text-muted)]">
                  {t('challenge.iranian.dayLabel', {
                    n: localizeDigits(runDayPlan.day, settings.numeralStyle),
                  })}
                </div>
                <div className="font-num text-sm font-semibold text-[var(--text-primary)]">
                  {t('challenge.iranian.setProgress', {
                    a: localizeDigits(currentStep.setNumber, settings.numeralStyle),
                    b: localizeDigits(currentStep.totalSets, settings.numeralStyle),
                  })}
                </div>
              </div>
            </div>
            <div className="h-2 w-full rounded-full bg-[var(--bg-surface-muted)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-all duration-200"
                style={{ width: `${runProgressPct}%` }}
              />
            </div>
          </Card>

          {timerMode !== 'none' ? (
            <Card className="py-10 px-6 flex flex-col items-center text-center gap-5 border-2 border-[var(--accent)]">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent)]">
                <Timer className="w-4 h-4" />
                <span>
                  {timerMode === 'plank'
                    ? `${t('challenges.plankHold')} · ${getExerciseName(currentStep.exerciseId)}`
                    : t('challenges.resting')}
                </span>
              </div>
              <div dir="ltr" className="font-num text-7xl font-bold text-[var(--text-primary)]">
                {formatClockMs(stepTimer.snapshot.displayMs, settings.numeralStyle, {
                  roundUpSeconds: true,
                })}
              </div>
              <Button
                variant="secondary"
                onClick={() => {
                  stepTimer.reset();
                  if (timerMode === 'plank') {
                    setTimerMode('none');
                    advanceStep(false);
                  } else {
                    setTimerMode('none');
                  }
                }}
                iconStart={<FastForward className="w-4 h-4" />}
              >
                {t('challenges.skipTimer')}
              </Button>
            </Card>
          ) : (
            <Card className="py-9 px-6 flex flex-col items-center text-center gap-3.5">
              <div className="text-xs font-medium text-[var(--text-muted)]">
                {t(`challenge.iranian.phase.${currentStep.phase}`)} ·{' '}
                {currentStep.kind === 'plank'
                  ? t('challenge.iranian.plankOnlyHint')
                  : t('challenge.iranian.pushupOnlyHint')}
              </div>
              <div className="font-num text-7xl font-bold tracking-tight text-[var(--text-primary)]">
                {currentStep.kind === 'plank'
                  ? localizeDigits(currentStep.holdSec ?? 0, settings.numeralStyle)
                  : localizeDigits(currentStep.reps ?? 0, settings.numeralStyle)}
              </div>
              <div className="text-sm text-[var(--text-muted)]">
                {currentStep.kind === 'plank'
                  ? `${t('challenges.secUnit')}${currentStep.perSide ? ` · ${t('challenge.iranian.perSide')}` : ''}`
                  : t('challenges.repsUnit')}
              </div>
              <div className="text-xl font-bold text-[var(--text-primary)]">
                {getExerciseName(currentStep.exerciseId)}
              </div>
              <p className="text-xs text-[var(--text-secondary)] max-w-md leading-relaxed">
                {getExerciseCue(currentStep.exerciseId)}
              </p>
            </Card>
          )}

          {timerMode === 'none' && (
            <div className="space-y-2.5">
              {currentStep.kind === 'plank' && (currentStep.holdSec ?? 0) > 0 ? (
                <>
                  <Button
                    variant="primary"
                    size="lg"
                    fullWidth
                    className="min-h-[56px] text-base"
                    disabled={isPaused}
                    onClick={() => {
                      setTimerDurationSec(currentStep.holdSec ?? 20);
                      setTimerMode('plank');
                    }}
                    iconStart={<Timer className="w-5 h-5" />}
                  >
                    {t('challenge.iranian.holdTimerStart')} (
                    {localizeDigits(currentStep.holdSec ?? 0, settings.numeralStyle)}
                    {t('challenges.secUnit')})
                  </Button>
                  <Button
                    variant="secondary"
                    size="lg"
                    fullWidth
                    disabled={isPaused}
                    onClick={() => advanceStep(false)}
                    iconStart={<CheckCircle2 className="w-5 h-5" />}
                  >
                    {t('challenge.iranian.setDone')}
                  </Button>
                </>
              ) : (
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  className="min-h-[56px] text-base"
                  disabled={isPaused}
                  onClick={() => advanceStep(false)}
                  iconStart={<CheckCircle2 className="w-5 h-5" />}
                >
                  {t('challenge.iranian.setDone')}
                </Button>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Button
              variant="secondary"
              onClick={handleTogglePause}
              iconStart={isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            >
              {isPaused ? t('challenges.resume') : t('challenges.pause')}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                stepTimer.reset();
                void finishDayRun(runDayPlan, currentElapsedNow(), stepIndex, runSteps.length);
              }}
              iconStart={<Square className="w-4 h-4" />}
            >
              {t('challenges.finish')}
            </Button>
          </div>
        </div>
      )}

      {/* Completion Summary */}
      {runPhase === 'summary' && runDayPlan && (
        <Card className="space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-[var(--text-primary)]">
                {t('challenge.iranian.completeTitle', {
                  n: localizeDigits(runDayPlan.day, settings.numeralStyle),
                })}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {t('challenge.iranian.completeSub')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 py-4 border-y border-[var(--border-subtle)] text-center">
            <div>
              <div className="text-xs text-[var(--text-muted)]">{t('challenges.totalTime')}</div>
              <div dir="ltr" className="font-num text-xl font-bold text-[var(--text-primary)] mt-1">
                {formatClockMs(elapsedMs, settings.numeralStyle, { showTenths: false })}
              </div>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">{t('challenge.iranian.totalPushups')}</div>
              <div className="font-num text-xl font-bold text-[var(--accent)] mt-1">
                {localizeDigits(summaryReps, settings.numeralStyle)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">{t('challenge.iranian.totalPlankTime')}</div>
              <div className="font-num text-xl font-bold text-[var(--text-primary)] mt-1">
                {formatDurationShort(summaryPlankSec, settings.numeralStyle)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {runDayPlan.day < 30 && (
              <Button
                variant="primary"
                onClick={() => {
                  const nextDay = runDayPlan.day + 1;
                  void persistProgress(level, completedDays, nextDay);
                  setRunPhase('plan');
                }}
              >
                {t('challenge.iranian.nextDay', {
                  n: localizeDigits(runDayPlan.day + 1, settings.numeralStyle),
                })}
              </Button>
            )}
            <Button variant="secondary" onClick={() => setRunPhase('plan')}>
              {t('challenge.iranian.backToPlan')}
            </Button>
          </div>
        </Card>
      )}

      {/* Double confirmation modal for progress reset */}
      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title={t('challenge.iranian.resetTitle')}
        maxWidthClass="sm:max-w-sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setResetOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" onClick={() => void handleConfirmReset()}>
              {t('challenge.iranian.resetProgress')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          {t('challenge.iranian.resetBody')}
        </p>
      </Modal>
    </div>
  );
}
