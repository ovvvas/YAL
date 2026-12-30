import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  FastForward,
  Pause,
  Play,
  RotateCcw,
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
import { localizeDigits } from '../../../core/utils/format';
import { Button, Card, CardDivider, SegmentedControl, useToast } from '../../../shared/ui';
import type { Exercise } from '../../exercises/types';
import { formatClockMs } from '../../timer/engine/formatClock';
import type { CountdownConfig } from '../../timer/engine/types';
import { useWorkoutTimer } from '../../timer/hooks/useWorkoutTimer';
import {
  StepChallengeEngine,
  buildFiveHundredSteps,
  buildHaftKhanSteps,
  buildJuarezValleySteps,
  buildLadderSteps,
  buildMikeTysonSteps,
  buildPersianPushUpSteps,
  buildWaveAfterWaveSteps,
  isPlankExercise,
  isPushUpExercise,
  type MikeTysonTier,
  type ProgressionStep,
  type ProgressionSummary,
} from '../engines';
import { appendChallengeLog } from '../storage/challengeRepository';
import type { ChallengeId } from '../types';
import { ChallengeSplitChart } from './ChallengeSplitChart';
import { ExerciseSelectField } from './ExerciseSelectField';

type ProgressionChallengeId = Exclude<ChallengeId, 'deck-of-pain' | 'greasing-groove'>;

const DEFAULT_HAFT_KHAN_EXERCISES = [
  'bw-air-squat',
  'bw-push-up',
  'bw-sit-up',
  'bw-reverse-lunge',
  'bw-mountain-climber',
  'bw-glute-bridge',
  'bw-plank',
];

export interface StepChallengeRunnerProps {
  challengeId: ProgressionChallengeId;
  exercises: readonly Exercise[];
  onBack: () => void;
  onLogged?: () => void;
}

export function StepChallengeRunner({
  challengeId,
  exercises,
  onBack,
  onLogged,
}: StepChallengeRunnerProps) {
  const { settings, t } = useAppSettings();
  const { showToast } = useToast();

  // Setup configuration states tailored per challenge
  const [juarezPeak, setJuarezPeak] = useState<'10' | '15' | '20'>('10');
  const [primaryEx, setPrimaryEx] = useState(() =>
    challengeId === 'mike-tyson' || challengeId === 'five-hundred'
      ? 'bw-air-squat'
      : challengeId === 'persian-push-up'
        ? 'bw-push-up'
        : 'bw-burpee'
  );
  const [secondaryEx, setSecondaryEx] = useState(() =>
    challengeId === 'persian-push-up'
      ? 'bw-plank'
      : challengeId === 'juarez-valley'
        ? ''
        : 'bw-air-squat'
  );
  const [thirdEx, setThirdEx] = useState('bw-sit-up');

  const [ladderDir, setLadderDir] = useState<'up' | 'down' | 'pyramid'>('pyramid');
  const [ladderStart, setLadderStart] = useState(1);
  const [ladderEnd, setLadderEnd] = useState(10);
  const [ladderStep, setLadderStep] = useState(1);
  const [ladderCount, setLadderCount] = useState<'1' | '2' | '3'>('1');

  const [tysonTier, setTysonTier] = useState<MikeTysonTier>('standard');
  const [tysonRestSec, setTysonRestSec] = useState(60);

  const [waveUseSecond, setWaveUseSecond] = useState<'1' | '2'>('1');
  const [haftExercises, setHaftExercises] = useState<string[]>(DEFAULT_HAFT_KHAN_EXERCISES);

  // Active execution state
  const [phase, setPhase] = useState<'setup' | 'active' | 'summary'>('setup');
  const [currentStep, setCurrentStep] = useState<ProgressionStep | null>(null);
  const [completedUnits, setCompletedUnits] = useState(0);
  const [totalUnits, setTotalUnits] = useState(0);
  const [completedReps, setCompletedReps] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [summary, setSummary] = useState<ProgressionSummary | null>(null);

  // Embedded Phase 2 Countdown Timer for Persian Push-up plank holds & Mike Tyson rest
  const [subTimerMode, setSubTimerMode] = useState<'none' | 'plank' | 'rest'>('none');
  const [subTimerSec, setSubTimerSec] = useState(10);

  const engineRef = useRef<StepChallengeEngine | null>(null);
  const startedAtIsoRef = useRef<string>('');
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const exerciseMap = useMemo(() => {
    const map = new Map<string, Exercise>();
    exercises.forEach((ex) => map.set(ex.id, ex));
    return map;
  }, [exercises]);

  const pushUpExercises = useMemo(
    () => exercises.filter(isPushUpExercise),
    [exercises]
  );
  const plankExercises = useMemo(
    () => exercises.filter(isPlankExercise),
    [exercises]
  );

  const getExerciseName = useCallback(
    (id: string) => exerciseMap.get(id)?.name[settings.language] ?? id,
    [exerciseMap, settings.language]
  );

  const formatGroupLabel = useCallback(
    (label: string) => {
      if (label === 'wave1') return t('challenge.wave.wave1');
      if (label === 'wave2') return t('challenge.wave.wave2');
      if (label === 'wave3') return t('challenge.wave.wave3');
      if (label === 'beach') return t('challenge.wave.beach');
      return localizeDigits(label, settings.numeralStyle);
    },
    [settings.numeralStyle, t]
  );

  const persistSummary = useCallback(
    async (done: ProgressionSummary) => {
      setSummary(done);
      setSubTimerMode('none');
      setPhase('summary');
      void wakeLockService.release();
      playCueBeep('complete', settingsRef.current);
      triggerHaptic('success', settingsRef.current);
      await appendChallengeLog({
        id: `${challengeId}-${Date.now()}`,
        challengeId,
        startedAt: startedAtIsoRef.current || new Date().toISOString(),
        endedAt: new Date().toISOString(),
        totalElapsedMs: done.totalElapsedMs,
        totalReps: done.totalReps,
        completedUnits: done.completedUnits,
        totalUnits: done.totalUnits,
        splits: done.groupSplits.length > 0 ? done.groupSplits : done.splits,
        metrics: done.metrics,
      });
      showToast(t('challenges.savedToast'), 'success');
      onLogged?.();
    },
    [challengeId, onLogged, showToast, t]
  );

  const announceStep = useCallback(
    (step: ProgressionStep | null) => {
      if (!step || step.exerciseIds.length === 0) return;
      const primary = exerciseMap.get(step.exerciseIds[0]);
      if (!primary) return;
      speakExerciseAnnouncement(primary.name, settingsRef.current.voiceLanguage, settingsRef.current);
    },
    [exerciseMap]
  );

  const advanceCoreStep = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.advance();
    setCompletedUnits(engine.getSummary().completedUnits);
    setCompletedReps(engine.getCompletedReps());
    setElapsedMs(engine.getElapsedMs());
    if (engine.state === 'COMPLETED') {
      void persistSummary(engine.getSummary());
    } else {
      const nextStep = engine.getCurrentStep();
      setCurrentStep(nextStep);
      announceStep(nextStep);
    }
  }, [announceStep, persistSummary]);

  const countdownConfig = useMemo<CountdownConfig>(
    () => ({ mode: 'countdown', durationSec: Math.max(1, subTimerSec) }),
    [subTimerSec]
  );

  const subTimer = useWorkoutTimer(countdownConfig, {
    leadInSec: 0,
    onComplete: () => {
      if (subTimerMode === 'plank') {
        setSubTimerMode('none');
        advanceCoreStep();
      } else if (subTimerMode === 'rest') {
        setSubTimerMode('none');
      }
    },
  });

  // Start the embedded Phase 2 countdown as soon as subTimerMode activates
  useEffect(() => {
    if (subTimerMode === 'none') return;
    const id = window.setTimeout(() => {
      subTimer.start();
    }, 30);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subTimerMode, subTimerSec]);

  // Clean up wake lock on unmount
  useEffect(() => {
    return () => {
      void wakeLockService.release();
    };
  }, []);

  // Active total clock loop
  useEffect(() => {
    if (phase !== 'active' || isPaused) return;
    let rafId = 0;
    let lastEmit = 0;
    const loop = (now: number) => {
      if (now - lastEmit >= 75 && engineRef.current) {
        lastEmit = now;
        setElapsedMs(engineRef.current.getElapsedMs());
      }
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [phase, isPaused]);

  const buildStepsFromConfig = (): ProgressionStep[] => {
    switch (challengeId) {
      case 'juarez-valley':
        return buildJuarezValleySteps(
          Number(juarezPeak),
          primaryEx,
          secondaryEx || undefined
        );
      case 'ladder': {
        const list =
          ladderCount === '1'
            ? [primaryEx]
            : ladderCount === '2'
              ? [primaryEx, secondaryEx || 'bw-air-squat']
              : [primaryEx, secondaryEx || 'bw-air-squat', thirdEx];
        return buildLadderSteps(ladderDir, ladderStart, ladderEnd, ladderStep, list);
      }
      case 'mike-tyson':
        return buildMikeTysonSteps(tysonTier, tysonRestSec, primaryEx);
      case 'wave-after-wave':
        return buildWaveAfterWaveSteps(
          waveUseSecond === '2' ? [primaryEx, secondaryEx || 'bw-air-squat'] : [primaryEx]
        );
      case 'five-hundred':
        return buildFiveHundredSteps(primaryEx);
      case 'persian-push-up':
        return buildPersianPushUpSteps(primaryEx, secondaryEx || 'bw-plank');
      case 'haft-khan':
        return buildHaftKhanSteps(haftExercises);
    }
  };

  const handleStart = () => {
    const steps = buildStepsFromConfig();
    const engine = new StepChallengeEngine(challengeId, steps);
    engine.start();
    engineRef.current = engine;
    startedAtIsoRef.current = new Date().toISOString();
    setTotalUnits(steps.length);
    setCompletedUnits(0);
    setCompletedReps(0);
    setElapsedMs(0);
    setCurrentStep(engine.getCurrentStep());
    setIsPaused(false);
    setSubTimerMode('none');
    setPhase('active');
    playCueBeep('go', settings);
    triggerHaptic('medium', settings);
    announceStep(engine.getCurrentStep());
    if (settings.keepScreenAwake) {
      void wakeLockService.acquire();
    }
  };

  const handleCompleteCurrentSet = () => {
    if (!currentStep || isPaused) return;
    triggerHaptic('light', settings);

    // Persian Push-up: auto-launch exact timed plank countdown via Phase 2 engine
    if (
      challengeId === 'persian-push-up' &&
      currentStep.secondaryLabel === 'plank' &&
      currentStep.secondaryTimerSec
    ) {
      setSubTimerSec(currentStep.secondaryTimerSec);
      setSubTimerMode('plank');
      return;
    }

    // Mike Tyson Squats: advance set, then launch exact rest countdown if present
    const restAfter =
      challengeId === 'mike-tyson' && currentStep.secondaryLabel === 'rest'
        ? currentStep.secondaryTimerSec ?? 0
        : 0;

    advanceCoreStep();

    if (restAfter > 0 && engineRef.current?.state === 'RUNNING') {
      setSubTimerSec(restAfter);
      setSubTimerMode('rest');
    }
  };

  const handleSkipSubTimer = () => {
    subTimer.reset();
    if (subTimerMode === 'plank') {
      setSubTimerMode('none');
      advanceCoreStep();
    } else {
      setSubTimerMode('none');
    }
  };

  const handleTogglePause = () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (isPaused) {
      engine.resume();
      if (subTimerMode !== 'none') subTimer.resume();
      setIsPaused(false);
    } else {
      engine.pause();
      if (subTimerMode !== 'none') subTimer.pause();
      setElapsedMs(engine.getElapsedMs());
      setIsPaused(true);
    }
  };

  const handleFinishEarly = () => {
    subTimer.reset();
    const engine = engineRef.current;
    if (!engine) return;
    void persistSummary(engine.finish());
  };

  const handleReset = () => {
    subTimer.reset();
    engineRef.current?.reset();
    void wakeLockService.release();
    setSubTimerMode('none');
    setSummary(null);
    setIsPaused(false);
    setPhase('setup');
  };

  const plannedReps = useMemo(() => {
    const steps = buildStepsFromConfig();
    return steps.reduce((sum, s) => sum + s.reps * s.exerciseIds.length, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    challengeId,
    juarezPeak,
    primaryEx,
    secondaryEx,
    thirdEx,
    ladderDir,
    ladderStart,
    ladderEnd,
    ladderStep,
    ladderCount,
    tysonTier,
    tysonRestSec,
    waveUseSecond,
    haftExercises,
  ]);

  const progressPct = totalUnits > 0 ? Math.round((completedUnits / totalUnits) * 100) : 0;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            subTimer.reset();
            void wakeLockService.release();
            onBack();
          }}
          iconStart={<ArrowLeft className="w-4 h-4 rtl-flip" />}
        >
          {t('challenges.backToList')}
        </Button>
        <span className="text-xs text-[var(--text-muted)]">
          {localizeDigits(plannedReps, settings.numeralStyle)} {t('challenges.repsUnit')}
        </span>
      </div>

      {phase === 'setup' && (
        <Card className="space-y-5">
          <div>
            <h2 className="text-xl font-bold text-[var(--text-primary)]">
              {t(`challenge.${challengeId}.title`)}
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              {t(`challenge.${challengeId}.desc`)}
            </p>
          </div>

          <CardDivider />

          {challengeId === 'juarez-valley' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('challenge.juarez.peak')}
                </span>
                <SegmentedControl<'10' | '15' | '20'>
                  ariaLabel={t('challenge.juarez.peak')}
                  value={juarezPeak}
                  fullWidth
                  onChange={setJuarezPeak}
                  options={[
                    { value: '10', label: localizeDigits(10, settings.numeralStyle) },
                    { value: '15', label: localizeDigits(15, settings.numeralStyle) },
                    { value: '20', label: localizeDigits(20, settings.numeralStyle) },
                  ]}
                />
              </div>
              <ExerciseSelectField
                id="jv-primary"
                label={t('challenges.exercise')}
                value={primaryEx}
                exercises={exercises}
                onChange={setPrimaryEx}
              />
              <ExerciseSelectField
                id="jv-transition"
                label={t('challenges.optionalExercise')}
                value={secondaryEx}
                exercises={exercises}
                onChange={setSecondaryEx}
                allowNone
                noneLabel={t('challenges.noneOption')}
              />
            </div>
          )}

          {challengeId === 'ladder' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('challenge.ladder.direction')}
                </span>
                <SegmentedControl<'up' | 'down' | 'pyramid'>
                  ariaLabel={t('challenge.ladder.direction')}
                  value={ladderDir}
                  fullWidth
                  onChange={setLadderDir}
                  options={[
                    { value: 'up', label: t('challenge.ladder.up') },
                    { value: 'down', label: t('challenge.ladder.down') },
                    { value: 'pyramid', label: t('challenge.ladder.pyramid') },
                  ]}
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <label className="space-y-1 text-xs text-[var(--text-secondary)]">
                  <span>{t('challenge.ladder.startRep')}</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={ladderStart}
                    onChange={(e) => setLadderStart(Math.max(1, Number(e.target.value) || 1))}
                    className="yal-focus w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
                  />
                </label>
                <label className="space-y-1 text-xs text-[var(--text-secondary)]">
                  <span>{t('challenge.ladder.endRep')}</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={ladderEnd}
                    onChange={(e) => setLadderEnd(Math.max(1, Number(e.target.value) || 1))}
                    className="yal-focus w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
                  />
                </label>
                <label className="space-y-1 text-xs text-[var(--text-secondary)]">
                  <span>{t('challenge.ladder.stepSize')}</span>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={ladderStep}
                    onChange={(e) => setLadderStep(Math.max(1, Number(e.target.value) || 1))}
                    className="yal-focus w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
                  />
                </label>
              </div>
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('challenge.ladder.exerciseCount')}
                </span>
                <SegmentedControl<'1' | '2' | '3'>
                  ariaLabel={t('challenge.ladder.exerciseCount')}
                  value={ladderCount}
                  fullWidth
                  onChange={setLadderCount}
                  options={[
                    { value: '1', label: localizeDigits(1, settings.numeralStyle) },
                    { value: '2', label: localizeDigits(2, settings.numeralStyle) },
                    { value: '3', label: localizeDigits(3, settings.numeralStyle) },
                  ]}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <ExerciseSelectField
                  id="lad-1"
                  label={t('challenges.exercise')}
                  value={primaryEx}
                  exercises={exercises}
                  onChange={setPrimaryEx}
                />
                {ladderCount !== '1' && (
                  <ExerciseSelectField
                    id="lad-2"
                    label={t('challenges.secondaryExercise')}
                    value={secondaryEx}
                    exercises={exercises}
                    onChange={setSecondaryEx}
                  />
                )}
                {ladderCount === '3' && (
                  <ExerciseSelectField
                    id="lad-3"
                    label={`${t('challenges.exercise')} 3`}
                    value={thirdEx}
                    exercises={exercises}
                    onChange={setThirdEx}
                  />
                )}
              </div>
            </div>
          )}

          {challengeId === 'mike-tyson' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('challenge.tyson.tier')}
                </span>
                <SegmentedControl<MikeTysonTier>
                  ariaLabel={t('challenge.tyson.tier')}
                  value={tysonTier}
                  fullWidth
                  onChange={setTysonTier}
                  options={[
                    { value: 'starter', label: t('challenge.tyson.starter') },
                    { value: 'standard', label: t('challenge.tyson.standard') },
                    { value: 'legend', label: t('challenge.tyson.legend') },
                  ]}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ExerciseSelectField
                  id="mt-ex"
                  label={t('challenges.exercise')}
                  value={primaryEx}
                  exercises={exercises}
                  onChange={setPrimaryEx}
                />
                <label className="space-y-1.5 text-xs font-medium text-[var(--text-secondary)]">
                  <span>
                    {t('challenges.restInterval')} ({t('challenges.secUnit')})
                  </span>
                  <select
                    value={tysonRestSec}
                    onChange={(e) => setTysonRestSec(Number(e.target.value))}
                    className="yal-focus w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)] cursor-pointer"
                  >
                    {[0, 30, 45, 60, 90, 120].map((s) => (
                      <option key={s} value={s}>
                        {localizeDigits(s, settings.numeralStyle)} {t('challenges.secUnit')}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          )}

          {challengeId === 'wave-after-wave' && (
            <div className="space-y-4">
              <SegmentedControl<'1' | '2'>
                ariaLabel={t('challenge.ladder.exerciseCount')}
                value={waveUseSecond}
                fullWidth
                onChange={setWaveUseSecond}
                options={[
                  { value: '1', label: `1 ${t('challenges.exercise')}` },
                  { value: '2', label: `2 ${t('challenges.exercise')}` },
                ]}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ExerciseSelectField
                  id="wave-1"
                  label={t('challenges.exercise')}
                  value={primaryEx}
                  exercises={exercises}
                  onChange={setPrimaryEx}
                />
                {waveUseSecond === '2' && (
                  <ExerciseSelectField
                    id="wave-2"
                    label={t('challenges.secondaryExercise')}
                    value={secondaryEx}
                    exercises={exercises}
                    onChange={setSecondaryEx}
                  />
                )}
              </div>
            </div>
          )}

          {challengeId === 'five-hundred' && (
            <ExerciseSelectField
              id="fh-ex"
              label={t('challenges.exercise')}
              value={primaryEx}
              exercises={exercises}
              onChange={setPrimaryEx}
            />
          )}

          {challengeId === 'persian-push-up' && (
            <div className="space-y-3">
              <p className="text-xs text-[var(--text-secondary)]">
                {t('challenge.iranian.strictBadge')}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ExerciseSelectField
                  id="pp-push"
                  label={`${t('challenge.persian.pushUpMove')} (${t('challenge.iranian.pushupOnlyHint')})`}
                  value={pushUpExercises.some((e) => e.id === primaryEx) ? primaryEx : 'bw-push-up'}
                  exercises={pushUpExercises}
                  onChange={setPrimaryEx}
                />
                <ExerciseSelectField
                  id="pp-plank"
                  label={`${t('challenge.persian.plankMove')} (${t('challenge.iranian.plankOnlyHint')})`}
                  value={plankExercises.some((e) => e.id === secondaryEx) ? secondaryEx : 'bw-plank'}
                  exercises={plankExercises}
                  onChange={setSecondaryEx}
                />
              </div>
            </div>
          )}

          {challengeId === 'haft-khan' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {haftExercises.map((exId, idx) => (
                <ExerciseSelectField
                  key={idx}
                  id={`hk-${idx}`}
                  label={t('challenge.haft.trialLabel', {
                    n: localizeDigits(idx + 1, settings.numeralStyle),
                  })}
                  value={exId}
                  exercises={exercises}
                  onChange={(val) =>
                    setHaftExercises((prev) => prev.map((item, i) => (i === idx ? val : item)))
                  }
                />
              ))}
            </div>
          )}

          <div className="pt-2">
            <Button
              variant="primary"
              size="lg"
              fullWidth
              iconStart={<Play className="w-5 h-5" />}
              onClick={handleStart}
            >
              {t('challenges.start')}
            </Button>
          </div>
        </Card>
      )}

      {phase === 'active' && currentStep && (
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
                <div className="text-xs text-[var(--text-muted)]">{t('challenges.totalReps')}</div>
                <div className="font-num text-lg font-semibold text-[var(--accent)]">
                  {localizeDigits(completedReps, settings.numeralStyle)}
                </div>
              </div>
              <div className="text-end">
                <div className="text-xs text-[var(--text-muted)]">{t('challenges.unitsDone')}</div>
                <div className="font-num text-lg font-semibold text-[var(--text-primary)]">
                  {localizeDigits(completedUnits, settings.numeralStyle)}/
                  {localizeDigits(totalUnits, settings.numeralStyle)}
                </div>
              </div>
            </div>
            <div className="h-2 w-full rounded-full bg-[var(--bg-surface-muted)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </Card>

          {subTimerMode !== 'none' ? (
            <Card className="py-10 px-6 flex flex-col items-center text-center gap-5 border-2 border-[var(--accent)]">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent)]">
                <Timer className="w-4 h-4" />
                <span>
                  {subTimerMode === 'plank'
                    ? `${t('challenges.plankHold')} · ${getExerciseName(currentStep.transitionText ?? 'bw-plank')}`
                    : t('challenges.resting')}
                </span>
              </div>
              <div dir="ltr" className="font-num text-7xl font-bold text-[var(--text-primary)]">
                {formatClockMs(subTimer.snapshot.displayMs, settings.numeralStyle, {
                  roundUpSeconds: true,
                })}
              </div>
              <Button
                variant="secondary"
                onClick={handleSkipSubTimer}
                iconStart={<FastForward className="w-4 h-4" />}
              >
                {t('challenges.skipTimer')}
              </Button>
            </Card>
          ) : (
            <Card className="py-10 px-6 flex flex-col items-center text-center gap-4">
              <div className="text-xs font-medium text-[var(--text-muted)]">
                {formatGroupLabel(currentStep.groupLabel)} ·{' '}
                {localizeDigits(currentStep.setLabel, settings.numeralStyle)}
              </div>
              <div className="font-num text-7xl font-bold tracking-tight text-[var(--text-primary)]">
                {localizeDigits(currentStep.reps, settings.numeralStyle)}
              </div>
              <div className="text-sm text-[var(--text-muted)]">{t('challenges.repsUnit')}</div>
              <div className="space-y-1">
                {currentStep.exerciseIds.map((id) => (
                  <div key={id} className="text-lg font-semibold text-[var(--text-primary)]">
                    {getExerciseName(id)}
                  </div>
                ))}
              </div>
              {currentStep.secondaryLabel === 'plank' && currentStep.secondaryTimerSec && (
                <div className="text-xs text-[var(--accent)] font-medium mt-1">
                  {t('challenges.upNext')}: {getExerciseName(currentStep.transitionText ?? 'bw-plank')}{' '}
                  · {localizeDigits(currentStep.secondaryTimerSec, settings.numeralStyle)}
                  {t('challenges.secUnit')}
                </div>
              )}
              {currentStep.secondaryLabel === 'transition' && currentStep.transitionText && (
                <div className="text-xs text-[var(--text-secondary)] mt-1">
                  {t('challenges.upNext')}: {getExerciseName(currentStep.transitionText)}
                </div>
              )}
            </Card>
          )}

          {subTimerMode === 'none' && (
            <Button
              variant="primary"
              size="lg"
              fullWidth
              className="min-h-[56px] text-base"
              disabled={isPaused}
              onClick={handleCompleteCurrentSet}
              iconStart={<CheckCircle2 className="w-5 h-5" />}
            >
              {challengeId === 'persian-push-up'
                ? t('challenges.pushUpsDone')
                : t('challenges.completeSet')}
            </Button>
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
              onClick={handleFinishEarly}
              iconStart={<Square className="w-4 h-4" />}
            >
              {t('challenges.finish')}
            </Button>
          </div>
        </div>
      )}

      {phase === 'summary' && summary && (
        <Card className="space-y-6">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-7 h-7 text-[var(--success)] shrink-0" />
            <div>
              <h2 className="text-xl font-bold text-[var(--text-primary)]">
                {t('challenges.summaryTitle')}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {t(`challenge.${challengeId}.title`)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <div className="text-xs text-[var(--text-muted)]">{t('challenges.totalTime')}</div>
              <div dir="ltr" className="font-num text-xl font-bold text-[var(--text-primary)] mt-0.5">
                {formatClockMs(summary.totalElapsedMs, settings.numeralStyle, { showTenths: true })}
              </div>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">{t('challenges.totalReps')}</div>
              <div className="font-num text-xl font-bold text-[var(--text-primary)] mt-0.5">
                {localizeDigits(summary.totalReps, settings.numeralStyle)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">{t('challenges.unitsDone')}</div>
              <div className="font-num text-xl font-bold text-[var(--text-primary)] mt-0.5">
                {localizeDigits(summary.completedUnits, settings.numeralStyle)}/
                {localizeDigits(summary.totalUnits, settings.numeralStyle)}
              </div>
            </div>
          </div>

          {(summary.groupSplits.length > 0 || summary.splits.length > 0) && (
            <>
              <CardDivider />
              <ChallengeSplitChart
                title={t('challenges.groupSplitsTitle')}
                splits={(summary.groupSplits.length > 0 ? summary.groupSplits : summary.splits).map(
                  (s) => ({
                    label: formatGroupLabel(s.label),
                    durationMs: s.durationMs,
                    reps: s.reps,
                  })
                )}
              />
            </>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            <Button
              variant="primary"
              onClick={handleReset}
              iconStart={<RotateCcw className="w-4 h-4" />}
            >
              {t('challenges.reset')}
            </Button>
            <Button variant="secondary" onClick={onBack}>
              {t('challenges.backToList')}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
