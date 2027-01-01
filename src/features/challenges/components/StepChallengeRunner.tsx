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
import { isDynamicExercise } from '../../exercises/exerciseService';
import type { Exercise } from '../../exercises/types';
import { formatClockMs } from '../../timer/engine/formatClock';
import type { CountdownConfig } from '../../timer/engine/types';
import { useWorkoutTimer } from '../../timer/hooks/useWorkoutTimer';
import {
  JUAREZ_VALLEY_LENGTHS,
  StepChallengeEngine,
  buildDualLadderRounds,
  buildDualLadderSteps,
  buildFiveHundredSteps,
  buildHaftKhanSteps,
  buildJuarezValleySequence,
  buildJuarezValleySteps,
  buildLadderSequence,
  buildLadderSteps,
  buildMikeTysonStations,
  buildMikeTysonSteps,
  buildPersianPushUpSteps,
  buildWaveAfterWaveSteps,
  isPlankExercise,
  isPushUpExercise,
  type JuarezValleyMode,
  type MikeTysonRunMode,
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
  'bw-jumping-jack',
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
  const [juarezPeak, setJuarezPeak] = useState<'5' | '10' | '15' | '20' | '25' | '30'>('20');
  const [juarezMode, setJuarezMode] = useState<JuarezValleyMode>('standard');
  const [primaryEx, setPrimaryEx] = useState(() =>
    challengeId === 'mike-tyson' || challengeId === 'five-hundred'
      ? 'bw-air-squat'
      : challengeId === 'persian-push-up' || challengeId === 'ladder'
        ? 'bw-push-up'
        : 'bw-burpee'
  );
  const [secondaryEx, setSecondaryEx] = useState(() =>
    challengeId === 'persian-push-up'
      ? 'bw-plank'
      : challengeId === 'juarez-valley'
        ? ''
        : challengeId === 'ladder'
          ? 'pb-strict-pull-up'
          : 'bw-air-squat'
  );
  const [thirdEx, setThirdEx] = useState('bw-sit-up');

  const [ladderDir, setLadderDir] = useState<'up' | 'down' | 'pyramid' | 'dual'>('pyramid');
  const [ladderStart, setLadderStart] = useState(1);
  const [ladderEnd, setLadderEnd] = useState(10);
  const [ladderStep, setLadderStep] = useState(1);
  const [ladderRepeatPeak, setLadderRepeatPeak] = useState<'single' | 'double'>('single');
  const [ladderCount, setLadderCount] = useState<'1' | '2' | '3'>('1');
  const [dualBase, setDualBase] = useState(10);

  const [tysonTier, setTysonTier] = useState<MikeTysonTier>('stations');
  const [tysonRestSec, setTysonRestSec] = useState(0);
  const [tysonRunMode, setTysonRunMode] = useState<MikeTysonRunMode>('station');
  const [stationRepCount, setStationRepCount] = useState(0);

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

  const dynamicExercises = useMemo(
    () => exercises.filter(isDynamicExercise),
    [exercises]
  );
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
    setStationRepCount(0);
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
          secondaryEx || undefined,
          juarezMode
        );
      case 'ladder': {
        if (ladderDir === 'dual') {
          return buildDualLadderSteps(dualBase, primaryEx, secondaryEx || 'pb-strict-pull-up');
        }
        const list =
          ladderCount === '1'
            ? [primaryEx]
            : ladderCount === '2'
              ? [primaryEx, secondaryEx || 'bw-air-squat']
              : [primaryEx, secondaryEx || 'bw-air-squat', thirdEx];
        return buildLadderSteps(
          ladderDir,
          ladderStart,
          ladderEnd,
          ladderStep,
          list,
          ladderRepeatPeak === 'double'
        );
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
    setStationRepCount(0);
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
    setStationRepCount(0);
    setIsPaused(false);
    setPhase('setup');
  };

  const handleTapRepCounter = () => {
    if (!currentStep || isPaused || subTimerMode !== 'none') return;
    const next = stationRepCount + 1;
    if (next >= currentStep.reps) {
      setStationRepCount(0);
      playCueBeep('go', settings);
      triggerHaptic('medium', settings);
      handleCompleteCurrentSet();
    } else {
      setStationRepCount(next);
      playCueBeep('tick', settings);
      triggerHaptic('light', settings);
    }
  };

  const plannedReps = useMemo(() => {
    const steps = buildStepsFromConfig();
    return steps.reduce((sum, s) => sum + s.reps * s.exerciseIds.length, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    challengeId,
    juarezPeak,
    juarezMode,
    primaryEx,
    secondaryEx,
    thirdEx,
    ladderDir,
    ladderStart,
    ladderEnd,
    ladderStep,
    ladderRepeatPeak,
    ladderCount,
    dualBase,
    tysonTier,
    tysonRestSec,
    waveUseSecond,
    haftExercises,
  ]);

  const juarezPreview = useMemo(() => {
    const n = Number(juarezPeak);
    const seq = buildJuarezValleySequence(n, juarezMode);
    const stdSeq = buildJuarezValleySequence(n, 'standard');
    const proSeq = buildJuarezValleySequence(n, 'professional');
    const totalSets = seq.length;
    const totalReps = seq.reduce((sum, r) => sum + r, 0);
    const startPair = seq.length >= 2 ? `${seq[0]} + ${seq[1]}` : `${seq[0] ?? 0}`;
    const endPair =
      seq.length >= 2
        ? `${seq[seq.length - 2]} + ${seq[seq.length - 1]}`
        : `${seq[seq.length - 1] ?? 0}`;
    return {
      n,
      seq,
      halfLen: stdSeq.length,
      totalSets,
      totalReps,
      startPair,
      endPair,
      stdSets: stdSeq.length,
      stdReps: stdSeq.reduce((s, r) => s + r, 0),
      proSets: proSeq.length,
      proReps: proSeq.reduce((s, r) => s + r, 0),
    };
  }, [juarezPeak, juarezMode]);

  const ladderPreview = useMemo(() => {
    const dir = ladderDir === 'dual' ? 'pyramid' : ladderDir;
    const repeat = ladderRepeatPeak === 'double';
    const seq = buildLadderSequence(dir, ladderStart, ladderEnd, ladderStep, repeat);
    const maxRep = Math.max(1, ...seq);
    const moveCount = Number(ladderCount);
    const perMoveReps = seq.reduce((s, r) => s + r, 0);
    const totalReps = perMoveReps * moveCount;
    const first = seq[0] ?? 0;
    const last = seq[seq.length - 1] ?? 0;
    const midIdx =
      dir === 'pyramid'
        ? repeat
          ? Math.floor(seq.length / 2)
          : seq.indexOf(maxRep) + 1
        : -1;
    return {
      dir,
      seq,
      maxRep,
      totalSteps: seq.length,
      perMoveReps,
      totalReps,
      first,
      last,
      midIdx,
    };
  }, [ladderDir, ladderStart, ladderEnd, ladderStep, ladderRepeatPeak, ladderCount]);

  const dualPreview = useMemo(() => {
    const rounds = buildDualLadderRounds(dualBase);
    const move1Total = rounds.reduce((s, r) => s + r.descReps, 0);
    const move2Total = rounds.reduce((s, r) => s + r.ascReps, 0);
    const totalVolume = move1Total + move2Total;
    const execSample = rounds.slice(0, 3).flatMap((r) => [
      { id: `${r.round}-d`, move: primaryEx, reps: r.descReps, dir: 'down' as const },
      {
        id: `${r.round}-a`,
        move: secondaryEx || 'pb-strict-pull-up',
        reps: r.ascReps,
        dir: 'up' as const,
      },
    ]);
    return {
      base: rounds.length,
      rounds,
      move1Total,
      move2Total,
      totalVolume,
      execSample,
    };
  }, [dualBase, primaryEx, secondaryEx]);

  const tysonPreview = useMemo(() => {
    const stations = buildMikeTysonStations(10);
    const totalReps = stations.reduce((s, x) => s + x.reps, 0);
    const maxRep = stations[stations.length - 1]?.reps ?? 19;
    return { stations, totalStations: stations.length, totalReps, maxRep };
  }, []);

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
              {/* Valley Length Selector (N = 5, 10, 15, 20, 25, 30) */}
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('challenge.juarez.peak')}
                </span>
                <SegmentedControl<'5' | '10' | '15' | '20' | '25' | '30'>
                  ariaLabel={t('challenge.juarez.peak')}
                  value={juarezPeak}
                  fullWidth
                  onChange={setJuarezPeak}
                  options={JUAREZ_VALLEY_LENGTHS.map((n) => ({
                    value: String(n) as '5' | '10' | '15' | '20' | '25' | '30',
                    label: localizeDigits(n, settings.numeralStyle),
                  }))}
                />
              </div>

              {/* Difficulty / Version Selector: Standard vs Professional (Extended Valley) */}
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('challenge.juarez.mode')}
                </span>
                <SegmentedControl<JuarezValleyMode>
                  ariaLabel={t('challenge.juarez.mode')}
                  value={juarezMode}
                  fullWidth
                  onChange={setJuarezMode}
                  options={[
                    { value: 'standard', label: t('challenge.juarez.modeStandard') },
                    { value: 'professional', label: t('challenge.juarez.modeProfessional') },
                  ]}
                />
                {juarezMode === 'professional' && (
                  <p className="text-xs text-[var(--text-muted)]">
                    {t('challenge.juarez.extendedNote')}
                  </p>
                )}
              </div>

              {/* Pre-workout Set & Rep Calculator + Visual Valley Path */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/55 p-4 space-y-3.5">
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] py-2.5 px-2">
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {t('challenge.juarez.totalSets')}
                    </div>
                    <div className="font-num text-xl font-bold text-[var(--text-primary)] mt-0.5">
                      {localizeDigits(juarezPreview.totalSets, settings.numeralStyle)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] py-2.5 px-2">
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {t('challenge.juarez.totalReps')}
                    </div>
                    <div className="font-num text-xl font-bold text-[var(--accent)] mt-0.5">
                      {localizeDigits(juarezPreview.totalReps, settings.numeralStyle)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] py-2.5 px-2">
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {t('challenge.juarez.startEnd')}
                    </div>
                    <div
                      dir="ltr"
                      className="font-num text-xs sm:text-sm font-bold text-[var(--text-primary)] mt-1.5"
                    >
                      {localizeDigits(juarezPreview.startPair, settings.numeralStyle)} →{' '}
                      {localizeDigits(juarezPreview.endPair, settings.numeralStyle)}
                    </div>
                  </div>
                </div>

                {/* Mini Valley Bar Visualization */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span>{t('challenge.juarez.pathTitle')}</span>
                    <span className="font-num">
                      {t('challenge.juarez.modeStandard')}:{' '}
                      {localizeDigits(juarezPreview.stdSets, settings.numeralStyle)}/
                      {localizeDigits(juarezPreview.stdReps, settings.numeralStyle)} ·{' '}
                      {t('challenge.juarez.modeProfessional')}:{' '}
                      {localizeDigits(juarezPreview.proSets, settings.numeralStyle)}/
                      {localizeDigits(juarezPreview.proReps, settings.numeralStyle)}
                    </span>
                  </div>
                  <div
                    dir="ltr"
                    aria-hidden="true"
                    className="h-14 flex items-end gap-[2px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2 pt-2 pb-1.5"
                  >
                    {juarezPreview.seq.map((r, i) => {
                      const heightPct = Math.max(12, Math.round((r / juarezPreview.n) * 100));
                      const isSecondHalf =
                        juarezMode === 'professional' && i >= juarezPreview.halfLen;
                      return (
                        <div
                          key={i}
                          style={{ height: `${heightPct}%` }}
                          className={`flex-1 min-w-[2px] rounded-t-[2px] ${
                            isSecondHalf ? 'bg-[#D97706]/80' : 'bg-[var(--accent)]/85'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Scrollable sequence readout */}
                <div
                  dir="ltr"
                  className="text-xs font-num text-[var(--text-secondary)] leading-relaxed flex flex-wrap gap-1"
                >
                  {juarezPreview.seq.map((r, i) => {
                    const isTurn =
                      juarezMode === 'professional' && i === juarezPreview.halfLen;
                    return (
                      <span key={i} className="inline-flex items-center gap-1">
                        {isTurn && (
                          <span className="px-1 font-bold text-[#D97706]">|</span>
                        )}
                        <span
                          className={`px-1.5 py-0.5 rounded-md ${
                            juarezMode === 'professional' && i >= juarezPreview.halfLen
                              ? 'bg-[#D97706]/12 text-[#B45309]'
                              : 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                          }`}
                        >
                          {localizeDigits(r, settings.numeralStyle)}
                        </span>
                      </span>
                    );
                  })}
                </div>

                <p className="text-xs text-[var(--text-muted)]">
                  {t('challenge.juarez.restCue')}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ExerciseSelectField
                  id="jv-primary"
                  label={t('challenges.exercise')}
                  value={primaryEx}
                  exercises={dynamicExercises}
                  onChange={setPrimaryEx}
                />
                <ExerciseSelectField
                  id="jv-transition"
                  label={t('challenges.optionalExercise')}
                  value={secondaryEx}
                  exercises={dynamicExercises}
                  onChange={setSecondaryEx}
                  allowNone
                  noneLabel={t('challenges.noneOption')}
                />
              </div>
            </div>
          )}

          {challengeId === 'ladder' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('challenge.ladder.direction')}
                </span>
                <SegmentedControl<'up' | 'down' | 'pyramid' | 'dual'>
                  ariaLabel={t('challenge.ladder.direction')}
                  value={ladderDir}
                  fullWidth
                  onChange={setLadderDir}
                  options={[
                    { value: 'up', label: t('challenge.ladder.up') },
                    { value: 'down', label: t('challenge.ladder.down') },
                    { value: 'pyramid', label: t('challenge.ladder.pyramid') },
                    { value: 'dual', label: t('challenge.ladder.dual') },
                  ]}
                />
              </div>

              {ladderDir !== 'dual' ? (
                <>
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

                  {ladderDir === 'pyramid' && (
                    <div className="space-y-1.5">
                      <span className="text-xs font-medium text-[var(--text-secondary)]">
                        {t('challenge.ladder.peakMode')}
                      </span>
                      <SegmentedControl<'single' | 'double'>
                        ariaLabel={t('challenge.ladder.peakMode')}
                        value={ladderRepeatPeak}
                        fullWidth
                        onChange={setLadderRepeatPeak}
                        options={[
                          { value: 'single', label: t('challenge.ladder.singlePeak') },
                          { value: 'double', label: t('challenge.ladder.doublePeak') },
                        ]}
                      />
                    </div>
                  )}

                  {/* Pre-workout Ladder Calculator & Sequence Preview */}
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/55 p-4 space-y-3.5">
                    <div className="grid grid-cols-3 gap-3 text-center">
                      <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] py-2.5 px-2">
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {t('challenge.ladder.totalSteps')}
                        </div>
                        <div className="font-num text-xl font-bold text-[var(--text-primary)] mt-0.5">
                          {localizeDigits(ladderPreview.totalSteps, settings.numeralStyle)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] py-2.5 px-2">
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {t('challenge.ladder.totalReps')}
                        </div>
                        <div className="font-num text-xl font-bold text-[var(--accent)] mt-0.5">
                          {localizeDigits(ladderPreview.totalReps, settings.numeralStyle)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] py-2.5 px-2">
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {t('challenge.juarez.startEnd')}
                        </div>
                        <div
                          dir="ltr"
                          className="font-num text-xs sm:text-sm font-bold text-[var(--text-primary)] mt-1.5"
                        >
                          {localizeDigits(ladderPreview.first, settings.numeralStyle)} →{' '}
                          {ladderDir === 'pyramid'
                            ? `${localizeDigits(ladderPreview.maxRep, settings.numeralStyle)} → `
                            : ''}
                          {localizeDigits(ladderPreview.last, settings.numeralStyle)}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {t('challenge.ladder.pathTitle')}
                      </span>
                      <div
                        dir="ltr"
                        aria-hidden="true"
                        className="h-14 flex items-end gap-[2px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2 pt-2 pb-1.5"
                      >
                        {ladderPreview.seq.map((r, i) => {
                          const heightPct = Math.max(
                            14,
                            Math.round((r / ladderPreview.maxRep) * 100)
                          );
                          const isDesc =
                            ladderDir === 'pyramid' && ladderPreview.midIdx > 0 && i >= ladderPreview.midIdx;
                          return (
                            <div
                              key={i}
                              style={{ height: `${heightPct}%` }}
                              className={`flex-1 min-w-[2px] rounded-t-[2px] ${
                                isDesc ? 'bg-[#D97706]/80' : 'bg-[var(--accent)]/85'
                              }`}
                            />
                          );
                        })}
                      </div>
                    </div>

                    <div
                      dir="ltr"
                      className="text-xs font-num text-[var(--text-secondary)] leading-relaxed flex flex-wrap gap-1"
                    >
                      {ladderPreview.seq.map((r, i) => {
                        const isSplit =
                          ladderDir === 'pyramid' &&
                          ladderPreview.midIdx > 0 &&
                          i === ladderPreview.midIdx;
                        const isDesc =
                          ladderDir === 'pyramid' &&
                          ladderPreview.midIdx > 0 &&
                          i >= ladderPreview.midIdx;
                        return (
                          <span key={i} className="inline-flex items-center gap-1">
                            {isSplit && <span className="px-1 font-bold text-[#D97706]">|</span>}
                            <span
                              className={`px-1.5 py-0.5 rounded-md ${
                                isDesc
                                  ? 'bg-[#D97706]/12 text-[#B45309]'
                                  : 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                              }`}
                            >
                              {localizeDigits(r, settings.numeralStyle)}
                            </span>
                          </span>
                        );
                      })}
                    </div>

                    <p className="text-xs text-[var(--text-muted)]">
                      {t('challenge.ladder.restNote')}
                    </p>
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
                      exercises={dynamicExercises}
                      onChange={setPrimaryEx}
                    />
                    {ladderCount !== '1' && (
                      <ExerciseSelectField
                        id="lad-2"
                        label={t('challenges.secondaryExercise')}
                        value={secondaryEx}
                        exercises={dynamicExercises}
                        onChange={setSecondaryEx}
                      />
                    )}
                    {ladderCount === '3' && (
                      <ExerciseSelectField
                        id="lad-3"
                        label={`${t('challenges.exercise')} ${localizeDigits(3, settings.numeralStyle)}`}
                        value={thirdEx}
                        exercises={dynamicExercises}
                        onChange={setThirdEx}
                      />
                    )}
                  </div>
                </>
              ) : (
                <>
                  {/* Dual Ladder – Up & Down */}
                  <div className="space-y-2">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      {t('challenge.ladder.baseRungs')}
                    </span>
                    <div className="grid grid-cols-[1fr_auto] gap-2 items-center">
                      <div className="flex flex-wrap gap-1.5">
                        {[5, 8, 10, 12, 15, 20].map((val) => {
                          const active = dualBase === val;
                          return (
                            <button
                              key={val}
                              type="button"
                              onClick={() => setDualBase(val)}
                              className={`yal-focus min-h-[40px] min-w-[44px] px-3 rounded-xl text-sm font-num font-semibold border transition cursor-pointer ${
                                active
                                  ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                                  : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              {localizeDigits(val, settings.numeralStyle)}
                            </button>
                          );
                        })}
                      </div>
                      <input
                        type="number"
                        min={2}
                        max={30}
                        aria-label={t('challenge.ladder.baseRungs')}
                        value={dualBase}
                        onChange={(e) =>
                          setDualBase(Math.min(30, Math.max(2, Number(e.target.value) || 10)))
                        }
                        className="yal-focus w-20 min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-center text-[var(--text-primary)]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <ExerciseSelectField
                      id="dual-desc"
                      label={t('challenge.ladder.move1Desc')}
                      value={primaryEx}
                      exercises={dynamicExercises}
                      onChange={setPrimaryEx}
                    />
                    <ExerciseSelectField
                      id="dual-asc"
                      label={t('challenge.ladder.move2Asc')}
                      value={secondaryEx || 'pb-strict-pull-up'}
                      exercises={dynamicExercises}
                      onChange={setSecondaryEx}
                    />
                  </div>

                  {/* Pre-workout Dual Volume Summary, Round Table & Execution Order */}
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/55 p-4 space-y-4">
                    <div className="space-y-2">
                      <span className="text-[11px] font-medium text-[var(--text-muted)]">
                        {t('challenge.ladder.volumeTitle')}
                      </span>
                      <div className="grid grid-cols-3 gap-2.5 text-center">
                        <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] py-2.5 px-2">
                          <div className="text-[11px] text-[var(--text-muted)] truncate">
                            {getExerciseName(primaryEx)}
                          </div>
                          <div className="font-num text-xl font-bold text-[var(--accent)] mt-0.5">
                            {localizeDigits(dualPreview.move1Total, settings.numeralStyle)}
                          </div>
                        </div>
                        <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] py-2.5 px-2">
                          <div className="text-[11px] text-[var(--text-muted)] truncate">
                            {getExerciseName(secondaryEx || 'pb-strict-pull-up')}
                          </div>
                          <div className="font-num text-xl font-bold text-[#B45309] mt-0.5">
                            {localizeDigits(dualPreview.move2Total, settings.numeralStyle)}
                          </div>
                        </div>
                        <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] py-2.5 px-2">
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {t('challenge.ladder.totalReps')}
                          </div>
                          <div className="font-num text-xl font-bold text-[var(--text-primary)] mt-0.5">
                            {localizeDigits(dualPreview.totalVolume, settings.numeralStyle)}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Round-by-round Table */}
                    <div className="overflow-x-auto max-h-60 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                      <table className="w-full text-xs">
                        <thead className="sticky top-0 bg-[var(--bg-surface-muted)] border-b border-[var(--border-subtle)]">
                          <tr>
                            <th className="py-2 px-3 text-center font-semibold text-[var(--text-secondary)]">
                              {t('challenge.ladder.roundCol')}
                            </th>
                            <th className="py-2 px-3 text-center font-semibold text-[var(--accent)]">
                              {getExerciseName(primaryEx)} ↓
                            </th>
                            <th className="py-2 px-3 text-center font-semibold text-[#B45309]">
                              {getExerciseName(secondaryEx || 'pb-strict-pull-up')} ↑
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-subtle)]/60">
                          {dualPreview.rounds.map((r) => (
                            <tr key={r.round}>
                              <td className="py-1.5 px-3 text-center font-num text-[var(--text-muted)]">
                                {localizeDigits(r.round, settings.numeralStyle)}
                              </td>
                              <td className="py-1.5 px-3 text-center font-num font-semibold text-[var(--text-primary)]">
                                {localizeDigits(r.descReps, settings.numeralStyle)}
                              </td>
                              <td className="py-1.5 px-3 text-center font-num font-semibold text-[var(--text-primary)]">
                                {localizeDigits(r.ascReps, settings.numeralStyle)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="sticky bottom-0 bg-[var(--bg-surface-muted)] border-t border-[var(--border-subtle)] font-bold">
                          <tr>
                            <td className="py-2 px-3 text-center text-[var(--text-secondary)]">
                              {t('challenge.ladder.totalRow')}
                            </td>
                            <td className="py-2 px-3 text-center font-num text-[var(--accent)]">
                              {localizeDigits(dualPreview.move1Total, settings.numeralStyle)}
                            </td>
                            <td className="py-2 px-3 text-center font-num text-[#B45309]">
                              {localizeDigits(dualPreview.move2Total, settings.numeralStyle)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>

                    {/* Execution Order Sample */}
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-medium text-[var(--text-muted)]">
                        {t('challenge.ladder.execOrderTitle')}
                      </span>
                      <ol className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                        {dualPreview.execSample.map((step, idx) => (
                          <li
                            key={step.id}
                            className="flex items-center justify-between rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2.5 py-1.5"
                          >
                            <span className="truncate text-[var(--text-secondary)]">
                              <span className="font-num font-semibold text-[var(--text-muted)] me-1.5">
                                {localizeDigits(idx + 1, settings.numeralStyle)}.
                              </span>
                              {getExerciseName(step.move)}
                            </span>
                            <span
                              dir="ltr"
                              className={`font-num font-bold ms-2 shrink-0 ${
                                step.dir === 'down' ? 'text-[var(--accent)]' : 'text-[#B45309]'
                              }`}
                            >
                              {step.dir === 'down' ? '↓' : '↑'}{' '}
                              {localizeDigits(step.reps, settings.numeralStyle)}
                            </span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>
                </>
              )}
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
                    { value: 'stations', label: t('challenge.tyson.stations') },
                    { value: 'starter', label: t('challenge.tyson.starter') },
                    { value: 'standard', label: t('challenge.tyson.standard') },
                    { value: 'legend', label: t('challenge.tyson.legend') },
                  ]}
                />
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('challenge.tyson.modeLabel')}
                </span>
                <SegmentedControl<MikeTysonRunMode>
                  ariaLabel={t('challenge.tyson.modeLabel')}
                  value={tysonRunMode}
                  fullWidth
                  onChange={setTysonRunMode}
                  options={[
                    { value: 'station', label: t('challenge.tyson.modeStation') },
                    { value: 'rep-counter', label: t('challenge.tyson.modeRepCounter') },
                  ]}
                />
                {tysonRunMode === 'rep-counter' && (
                  <p className="text-xs text-[var(--text-muted)]">
                    {t('challenge.tyson.modeRepCounterHint')}
                  </p>
                )}
              </div>

              {tysonTier === 'stations' && (
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/55 p-4 space-y-3.5">
                  <div className="grid grid-cols-2 gap-3 text-center">
                    <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] py-2.5 px-2">
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {t('challenge.tyson.totalStations')}
                      </div>
                      <div className="font-num text-xl font-bold text-[var(--text-primary)] mt-0.5">
                        {localizeDigits(tysonPreview.totalStations, settings.numeralStyle)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] py-2.5 px-2">
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {t('challenge.tyson.totalReps')}
                      </div>
                      <div className="font-num text-xl font-bold text-[var(--accent)] mt-0.5">
                        {localizeDigits(tysonPreview.totalReps, settings.numeralStyle)}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {t('challenge.tyson.pathTitle')}
                    </span>
                    <div
                      dir="ltr"
                      aria-hidden="true"
                      className="h-14 flex items-end gap-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2 pt-2 pb-1.5"
                    >
                      {tysonPreview.stations.map((s) => {
                        const heightPct = Math.max(
                          12,
                          Math.round((s.reps / tysonPreview.maxRep) * 100)
                        );
                        return (
                          <div
                            key={s.station}
                            style={{ height: `${heightPct}%` }}
                            className="flex-1 rounded-t-[3px] bg-[var(--accent)]/85"
                          />
                        );
                      })}
                    </div>
                  </div>

                  <div className="overflow-x-auto max-h-60 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                    <table className="w-full text-xs">
                      <thead className="sticky top-0 bg-[var(--bg-surface-muted)] border-b border-[var(--border-subtle)]">
                        <tr>
                          <th className="py-2 px-3 text-center font-semibold text-[var(--text-secondary)]">
                            {t('challenge.tyson.stationCol')}
                          </th>
                          <th className="py-2 px-3 text-center font-semibold text-[var(--text-secondary)]">
                            {t('challenge.tyson.formulaCol')}
                          </th>
                          <th className="py-2 px-3 text-center font-semibold text-[var(--accent)]">
                            {t('challenge.tyson.repsCol')}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]/60">
                        {tysonPreview.stations.map((s) => (
                          <tr key={s.station}>
                            <td className="py-1.5 px-3 text-center font-num text-[var(--text-muted)]">
                              {localizeDigits(s.station, settings.numeralStyle)}
                            </td>
                            <td dir="ltr" className="py-1.5 px-3 text-center font-num text-[var(--text-secondary)]">
                              {localizeDigits(s.formula, settings.numeralStyle)}
                            </td>
                            <td className="py-1.5 px-3 text-center font-num font-semibold text-[var(--text-primary)]">
                              {localizeDigits(s.reps, settings.numeralStyle)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="sticky bottom-0 bg-[var(--bg-surface-muted)] border-t border-[var(--border-subtle)] font-bold">
                        <tr>
                          <td className="py-2 px-3 text-center text-[var(--text-secondary)]" colSpan={2}>
                            {t('challenge.tyson.totalRow')}
                          </td>
                          <td className="py-2 px-3 text-center font-num text-[var(--accent)]">
                            {localizeDigits(tysonPreview.totalReps, settings.numeralStyle)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ExerciseSelectField
                  id="mt-ex"
                  label={t('challenges.exercise')}
                  value={primaryEx}
                  exercises={dynamicExercises}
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
                    {[0, 15, 30, 45, 60, 90, 120].map((s) => (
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
                  exercises={dynamicExercises}
                  onChange={setPrimaryEx}
                />
                {waveUseSecond === '2' && (
                  <ExerciseSelectField
                    id="wave-2"
                    label={t('challenges.secondaryExercise')}
                    value={secondaryEx}
                    exercises={dynamicExercises}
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
              exercises={dynamicExercises}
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
                  exercises={dynamicExercises}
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

          {challengeId === 'mike-tyson' && subTimerMode === 'none' && (
            <SegmentedControl<MikeTysonRunMode>
              ariaLabel={t('challenge.tyson.modeLabel')}
              value={tysonRunMode}
              fullWidth
              onChange={(mode) => {
                setTysonRunMode(mode);
                setStationRepCount(0);
              }}
              options={[
                { value: 'station', label: t('challenge.tyson.modeStation') },
                { value: 'rep-counter', label: t('challenge.tyson.modeRepCounter') },
              ]}
            />
          )}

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
          ) : challengeId === 'mike-tyson' && tysonRunMode === 'rep-counter' ? (
            <button
              type="button"
              disabled={isPaused}
              onClick={handleTapRepCounter}
              aria-label={t('challenge.tyson.tapToCount')}
              className="yal-focus w-full min-h-[310px] rounded-3xl border-2 border-[var(--accent)]/60 bg-[var(--bg-surface)] active:bg-[var(--accent)]/10 active:scale-[0.985] transition-all px-6 py-8 flex flex-col items-center justify-between text-center gap-4 select-none cursor-pointer disabled:opacity-50"
            >
              <div className="space-y-1">
                <div className="text-xs font-medium text-[var(--text-muted)]">
                  {formatGroupLabel(currentStep.groupLabel)} ·{' '}
                  {localizeDigits(currentStep.setLabel, settings.numeralStyle)}
                </div>
                <div className="text-base font-semibold text-[var(--text-primary)]">
                  {getExerciseName(currentStep.exerciseIds[0])}
                </div>
              </div>

              <div className="space-y-2 w-full">
                <div dir="ltr" className="font-num leading-none flex items-baseline justify-center gap-2">
                  <span className="text-8xl font-bold text-[var(--accent)]">
                    {localizeDigits(stationRepCount, settings.numeralStyle)}
                  </span>
                  <span className="text-3xl font-semibold text-[var(--text-muted)]">
                    / {localizeDigits(currentStep.reps, settings.numeralStyle)}
                  </span>
                </div>
                <div className="h-2.5 w-full max-w-xs mx-auto rounded-full bg-[var(--bg-surface-muted)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-all duration-150"
                    style={{
                      width: `${Math.min(100, Math.round((stationRepCount / Math.max(1, currentStep.reps)) * 100))}%`,
                    }}
                  />
                </div>
                <div className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('challenge.tyson.remaining', {
                    n: localizeDigits(
                      Math.max(0, currentStep.reps - stationRepCount),
                      settings.numeralStyle
                    ),
                  })}
                </div>
              </div>

              <div className="w-full flex items-center justify-between gap-3 pt-1">
                <span className="text-xs font-semibold text-[var(--accent)]">
                  {t('challenge.tyson.tapToCount')}
                </span>
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    setStationRepCount((c) => Math.max(0, c - 1));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      e.stopPropagation();
                      setStationRepCount((c) => Math.max(0, c - 1));
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  {t('challenge.tyson.undoRep')}
                </span>
              </div>
            </button>
          ) : (
            <Card className="py-10 px-6 flex flex-col items-center text-center gap-4">
              <div className="text-xs font-medium text-[var(--text-muted)]">
                {formatGroupLabel(currentStep.groupLabel)} ·{' '}
                {localizeDigits(currentStep.setLabel, settings.numeralStyle)}
              </div>
              <div
                className={`font-num font-bold tracking-tight text-[var(--text-primary)] ${
                  challengeId === 'mike-tyson' ? 'text-8xl' : 'text-7xl'
                }`}
              >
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
              {challengeId === 'juarez-valley' && !currentStep.secondaryLabel && (
                <div className="text-xs text-[var(--text-muted)] mt-1">
                  {t('challenge.juarez.restCue')}
                </div>
              )}
            </Card>
          )}

          {subTimerMode === 'none' && !(challengeId === 'mike-tyson' && tysonRunMode === 'rep-counter') && (
            <Button
              variant="primary"
              size="lg"
              fullWidth
              className={challengeId === 'mike-tyson' ? 'min-h-[60px] text-lg font-bold' : 'min-h-[56px] text-base'}
              disabled={isPaused}
              onClick={handleCompleteCurrentSet}
              iconStart={<CheckCircle2 className="w-5 h-5" />}
            >
              {challengeId === 'persian-push-up'
                ? t('challenges.pushUpsDone')
                : challengeId === 'mike-tyson'
                  ? t('challenge.tyson.completeStation')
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
