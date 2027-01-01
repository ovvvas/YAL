import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, Pause, Play, RotateCcw, Save, Square } from 'lucide-react';
import {
  playCueBeep,
  triggerHaptic,
  wakeLockService,
} from '../../../core/audio/feedbackService';
import { useAppSettings } from '../../../core/context/AppSettingsContext';
import { localizeDigits } from '../../../core/utils/format';
import { Button, Card, CardDivider, SegmentedControl, Toggle, useToast } from '../../../shared/ui';
import { isDynamicExercise, isIsometricExercise } from '../../exercises/exerciseService';
import type { Exercise } from '../../exercises/types';
import { formatClockMs } from '../../timer/engine/formatClock';
import {
  DECK_OF_PAIN_DIFFICULTIES,
  DECK_OF_PAIN_RANK_RULES,
  DeckOfPainEngine,
  getRepsForRank,
  getSecondsForRank,
  type DeckOfPainSummary,
} from '../engines';
import {
  appendChallengeLog,
  loadDeckOfPainConfig,
  saveDeckOfPainConfig,
} from '../storage/challengeRepository';
import type {
  CardSuit,
  CardValueUnit,
  DeckOfPainConfig,
  DeckOfPainDifficulty,
  JokerCardConfig,
  PlayingCard,
} from '../types';
import { ChallengeSplitChart } from './ChallengeSplitChart';
import { ExerciseSelectField } from './ExerciseSelectField';
import { PlayingCardVisual, SuitSvg } from './PlayingCardVisual';

function suitSetupColorClass(suit: CardSuit, jokerIndex?: 1 | 2): string {
  if (suit === 'diamonds' || suit === 'hearts') return 'text-[#DC2626]';
  if (suit === 'joker') {
    return jokerIndex === 2 ? 'text-[#B45309]' : 'text-[#DC2626]';
  }
  return 'text-[var(--text-primary)]';
}

export interface DeckOfPainRunnerProps {
  exercises: readonly Exercise[];
  onBack: () => void;
  onLogged?: () => void;
}

const DEFAULT_JOKERS: [JokerCardConfig, JokerCardConfig] = [
  { exerciseId: 'bw-broad-jump', value: 30, unit: 'reps' },
  { exerciseId: 'bw-plank', value: 45, unit: 'seconds' },
];

const DEFAULT_CONFIG: DeckOfPainConfig = {
  difficulty: 'standard',
  suitExercises: {
    diamonds: 'bw-air-squat',
    spades: 'bw-push-up',
    hearts: 'bw-sit-up',
    clubs: 'bw-burpee',
  },
  includeJokers: false,
  jokerExerciseId: 'bw-broad-jump',
  jokerReps: 30,
  jokers: DEFAULT_JOKERS,
};

const QUICK_REPS = [15, 20, 30, 40, 50] as const;
const QUICK_SECONDS = [20, 30, 45, 60, 90] as const;

export function DeckOfPainRunner({ exercises, onBack, onLogged }: DeckOfPainRunnerProps) {
  const { settings, t } = useAppSettings();
  const { showToast } = useToast();

  const [config, setConfig] = useState<DeckOfPainConfig>(DEFAULT_CONFIG);
  const [phase, setPhase] = useState<'setup' | 'countdown' | 'active' | 'summary'>('setup');
  const [countdownSec, setCountdownSec] = useState(3);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [cardElapsedMs, setCardElapsedMs] = useState(0);
  const [currentCard, setCurrentCard] = useState<PlayingCard | null>(null);
  const [completedCount, setCompletedCount] = useState(0);
  const [totalCards, setTotalCards] = useState(52);
  const [isPaused, setIsPaused] = useState(false);
  const [summary, setSummary] = useState<DeckOfPainSummary | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);

  const engineRef = useRef<DeckOfPainEngine | null>(null);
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

  const isometricExercises = useMemo(
    () => exercises.filter(isIsometricExercise),
    [exercises]
  );

  const getExerciseUnit = useCallback(
    (id: string): CardValueUnit => {
      const ex = exerciseMap.get(id);
      return ex && isIsometricExercise(ex) ? 'seconds' : 'reps';
    },
    [exerciseMap]
  );

  const defaultDynamicId = useMemo(
    () => (dynamicExercises.some((e) => e.id === 'bw-broad-jump') ? 'bw-broad-jump' : (dynamicExercises[0]?.id ?? 'bw-push-up')),
    [dynamicExercises]
  );

  const defaultIsometricId = useMemo(
    () => (isometricExercises.some((e) => e.id === 'bw-plank') ? 'bw-plank' : (isometricExercises[0]?.id ?? 'bw-plank')),
    [isometricExercises]
  );

  const getExerciseName = useCallback(
    (id: string) => exerciseMap.get(id)?.name[settings.language] ?? id,
    [exerciseMap, settings.language]
  );

  const normalizeWithUnits = useCallback(
    (cfg: DeckOfPainConfig): DeckOfPainConfig => {
      const rawJokers: [JokerCardConfig, JokerCardConfig] = cfg.jokers
        ? [{ ...cfg.jokers[0] }, { ...cfg.jokers[1] }]
        : [
            { exerciseId: cfg.jokerExerciseId, value: cfg.jokerReps, unit: 'reps' },
            { exerciseId: cfg.jokerExerciseId, value: cfg.jokerReps, unit: 'reps' },
          ];
      const normalizedJokers = rawJokers.map((j) => {
        const pool = j.unit === 'seconds' ? isometricExercises : dynamicExercises;
        const fallbackId = j.unit === 'seconds' ? defaultIsometricId : defaultDynamicId;
        const validId = pool.length === 0 || pool.some((e) => e.id === j.exerciseId)
          ? j.exerciseId
          : fallbackId;
        return { ...j, exerciseId: validId };
      }) as [JokerCardConfig, JokerCardConfig];

      return {
        ...cfg,
        suitUnits: {
          spades: getExerciseUnit(cfg.suitExercises.spades),
          hearts: getExerciseUnit(cfg.suitExercises.hearts),
          diamonds: getExerciseUnit(cfg.suitExercises.diamonds),
          clubs: getExerciseUnit(cfg.suitExercises.clubs),
        },
        jokerExerciseId: normalizedJokers[0].exerciseId,
        jokerReps: normalizedJokers[0].value,
        jokers: normalizedJokers,
      };
    },
    [defaultDynamicId, defaultIsometricId, dynamicExercises, getExerciseUnit, isometricExercises]
  );

  // Resolve safe default joker fallback
  const effectiveDefaultConfig = useMemo<DeckOfPainConfig>(() => {
    const hasIsometric = isometricExercises.length > 0;
    return {
      ...DEFAULT_CONFIG,
      suitUnits: {
        diamonds: getExerciseUnit(DEFAULT_CONFIG.suitExercises.diamonds),
        spades: getExerciseUnit(DEFAULT_CONFIG.suitExercises.spades),
        hearts: getExerciseUnit(DEFAULT_CONFIG.suitExercises.hearts),
        clubs: getExerciseUnit(DEFAULT_CONFIG.suitExercises.clubs),
      },
      jokers: [
        { exerciseId: defaultDynamicId, value: 30, unit: 'reps' },
        {
          exerciseId: hasIsometric ? defaultIsometricId : defaultDynamicId,
          value: hasIsometric ? 45 : 30,
          unit: hasIsometric ? 'seconds' : 'reps',
        },
      ],
    };
  }, [defaultDynamicId, defaultIsometricId, getExerciseUnit, isometricExercises.length]);

  // Load saved Deck of Pain configuration on mount
  useEffect(() => {
    let active = true;
    void loadDeckOfPainConfig(effectiveDefaultConfig).then((loaded) => {
      if (active) setConfig(normalizeWithUnits(loaded));
    });
    return () => {
      active = false;
    };
  }, [effectiveDefaultConfig, normalizeWithUnits]);

  // Release wake lock on unmount
  useEffect(() => {
    return () => {
      void wakeLockService.release();
    };
  }, []);

  const resolvedJokers = useMemo<[JokerCardConfig, JokerCardConfig]>(() => {
    return (
      config.jokers ?? [
        { exerciseId: config.jokerExerciseId, value: config.jokerReps, unit: 'reps' },
        { exerciseId: config.jokerExerciseId, value: config.jokerReps, unit: 'reps' },
      ]
    );
  }, [config.jokers, config.jokerExerciseId, config.jokerReps]);

  const updateJoker = useCallback(
    (index: 0 | 1, patch: Partial<JokerCardConfig>) => {
      setConfig((prev) => {
        const current: [JokerCardConfig, JokerCardConfig] = prev.jokers
          ? [{ ...prev.jokers[0] }, { ...prev.jokers[1] }]
          : [
              { exerciseId: prev.jokerExerciseId, value: prev.jokerReps, unit: 'reps' },
              { exerciseId: prev.jokerExerciseId, value: prev.jokerReps, unit: 'reps' },
            ];
        const nextJoker: JokerCardConfig = {
          ...current[index],
          ...patch,
        };
        // Keep exercise list strictly aligned with counting unit:
        // seconds -> isometric holds only, reps -> dynamic movements only.
        if (patch.unit !== undefined) {
          const pool = patch.unit === 'seconds' ? isometricExercises : dynamicExercises;
          const fallbackId = patch.unit === 'seconds' ? defaultIsometricId : defaultDynamicId;
          if (pool.length > 0 && !pool.some((e) => e.id === nextJoker.exerciseId)) {
            nextJoker.exerciseId = fallbackId;
          }
        } else if (patch.exerciseId !== undefined) {
          nextJoker.unit = getExerciseUnit(patch.exerciseId);
        }
        current[index] = nextJoker;
        return {
          ...prev,
          jokerExerciseId: current[0].exerciseId,
          jokerReps: current[0].value,
          jokers: current,
        };
      });
    },
    [defaultDynamicId, defaultIsometricId, dynamicExercises, getExerciseUnit, isometricExercises]
  );

  const handleSaveConfig = async () => {
    setSavingConfig(true);
    try {
      const normalized = normalizeWithUnits({
        ...config,
        jokers: resolvedJokers,
        jokerExerciseId: resolvedJokers[0].exerciseId,
        jokerReps: resolvedJokers[0].value,
      });
      const saved = await saveDeckOfPainConfig(normalized);
      setConfig(saved);
      showToast(t('challenge.dop.configSaved'), 'success');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleStart = async () => {
    const normalized = normalizeWithUnits({
      ...config,
      jokers: resolvedJokers,
      jokerExerciseId: resolvedJokers[0].exerciseId,
      jokerReps: resolvedJokers[0].value,
    });
    setConfig(normalized);
    void saveDeckOfPainConfig(normalized);
    setPhase('countdown');
  };

  // Monotonic 3-second countdown before deck starts
  useEffect(() => {
    if (phase !== 'countdown') return;
    if (settingsRef.current.keepScreenAwake) {
      void wakeLockService.acquire();
    }
    const leadMs = 3000;
    const startTs = performance.now();
    let lastWhole = 3;
    setCountdownSec(3);
    playCueBeep('tick', settingsRef.current);
    triggerHaptic('light', settingsRef.current);

    const id = window.setInterval(() => {
      const remaining = leadMs - (performance.now() - startTs);
      if (remaining <= 0) {
        window.clearInterval(id);
        playCueBeep('go', settingsRef.current);
        triggerHaptic('medium', settingsRef.current);
        const engine = new DeckOfPainEngine(normalizeWithUnits(config));
        engine.start();
        engineRef.current = engine;
        startedAtIsoRef.current = new Date().toISOString();
        setCurrentCard(engine.getCurrentStep());
        setTotalCards(engine.getDeck().length);
        setCompletedCount(0);
        setElapsedMs(0);
        setCardElapsedMs(0);
        setIsPaused(false);
        setPhase('active');
        return;
      }
      const nextWhole = Math.ceil(remaining / 1000);
      if (nextWhole !== lastWhole) {
        lastWhole = nextWhole;
        setCountdownSec(nextWhole);
        playCueBeep('tick', settingsRef.current);
        triggerHaptic('light', settingsRef.current);
      }
    }, 60);

    return () => window.clearInterval(id);
  }, [phase, config, normalizeWithUnits]);

  // Active live clock loop
  useEffect(() => {
    if (phase !== 'active' || isPaused) return;
    let rafId = 0;
    let lastEmit = 0;
    const loop = (now: number) => {
      if (now - lastEmit >= 60 && engineRef.current) {
        lastEmit = now;
        setElapsedMs(engineRef.current.getElapsedMs());
        setCardElapsedMs(engineRef.current.getCurrentCardElapsedMs());
      }
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [phase, isPaused]);

  const persistSummary = useCallback(
    async (done: DeckOfPainSummary) => {
      setSummary(done);
      setPhase('summary');
      void wakeLockService.release();
      playCueBeep('complete', settingsRef.current);
      triggerHaptic('success', settingsRef.current);
      await appendChallengeLog({
        id: `dop-${Date.now()}`,
        challengeId: 'deck-of-pain',
        startedAt: startedAtIsoRef.current || new Date().toISOString(),
        endedAt: new Date().toISOString(),
        totalElapsedMs: done.totalElapsedMs,
        totalReps: done.totalReps,
        completedUnits: done.completedUnits,
        totalUnits: done.totalUnits,
        splits: done.splits,
        metrics: done.metrics,
      });
      showToast(t('challenges.savedToast'), 'success');
      onLogged?.();
    },
    [onLogged, showToast, t]
  );

  const handleNextCard = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || isPaused) return;
    triggerHaptic('light', settingsRef.current);
    engine.advance();
    setCompletedCount(engine.getRecords().length);
    setElapsedMs(engine.getElapsedMs());
    setCardElapsedMs(engine.getCurrentCardElapsedMs());

    if (engine.state === 'COMPLETED') {
      void persistSummary(engine.getSummary());
    } else {
      setCurrentCard(engine.getCurrentStep());
    }
  }, [isPaused, persistSummary]);

  // Keyboard shortcut: Space / Enter advances card when active and not paused
  useEffect(() => {
    if (phase !== 'active' || isPaused) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA' || target.tagName === 'BUTTON')) {
        return;
      }
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        handleNextCard();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, isPaused, handleNextCard]);

  const handleTogglePause = () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (isPaused) {
      engine.resume();
      setIsPaused(false);
    } else {
      engine.pause();
      setElapsedMs(engine.getElapsedMs());
      setCardElapsedMs(engine.getCurrentCardElapsedMs());
      setIsPaused(true);
    }
  };

  const handleFinishEarly = () => {
    const engine = engineRef.current;
    if (!engine) return;
    const done = engine.finish();
    void persistSummary(done);
  };

  const handleResetToSetup = () => {
    engineRef.current?.reset();
    void wakeLockService.release();
    setSummary(null);
    setIsPaused(false);
    setPhase('setup');
  };

  const progressPct = totalCards > 0 ? Math.round((completedCount / totalCards) * 100) : 0;
  const remainingCards = Math.max(0, totalCards - completedCount);

  const activeDifficulty: DeckOfPainDifficulty = config.difficulty ?? 'standard';
  const activeRankRules = DECK_OF_PAIN_RANK_RULES[activeDifficulty];

  const difficultyRuleSummary = useMemo(() => {
    const num = (v: number) => localizeDigits(v, settings.numeralStyle);
    if (activeRankRules.J === activeRankRules.Q && activeRankRules.Q === activeRankRules.K) {
      return t('challenge.dop.ruleSummaryUniform', {
        face: num(activeRankRules.J),
        ace: num(activeRankRules.A),
      });
    }
    return t('challenge.dop.ruleSummarySplit', {
      j: num(activeRankRules.J),
      q: num(activeRankRules.Q),
      k: num(activeRankRules.K),
      ace: num(activeRankRules.A),
    });
  }, [activeRankRules, settings.numeralStyle, t]);

  const previewSuitCards: PlayingCard[] = useMemo(
    () =>
      (
        [
          { suit: 'spades', rank: 'A' },
          { suit: 'hearts', rank: 'K' },
          { suit: 'diamonds', rank: 'Q' },
          { suit: 'clubs', rank: 'J' },
        ] as const
      ).map(({ suit, rank }) => {
        const exerciseId = config.suitExercises[suit];
        const unit = getExerciseUnit(exerciseId);
        return {
          id: `prev-${suit}`,
          suit,
          rank,
          reps:
            unit === 'seconds'
              ? getSecondsForRank(rank, config.jokerReps, activeDifficulty)
              : getRepsForRank(rank, config.jokerReps, activeDifficulty),
          unit,
          exerciseId,
        };
      }),
    [activeDifficulty, config.jokerReps, config.suitExercises, getExerciseUnit]
  );

  const getUnitLabel = useCallback(
    (unit?: CardValueUnit) =>
      unit === 'seconds' ? t('challenge.dop.unitSeconds') : t('challenges.repsUnit'),
    [t]
  );

  const getSuitCardLabel = useCallback(
    (card: PlayingCard) => {
      if (card.suit === 'joker') {
        return card.jokerIndex === 2 ? t('challenge.dop.joker2Short') : t('challenge.dop.joker1Short');
      }
      return t(`challenge.suit.${card.suit}`);
    },
    [t]
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            void wakeLockService.release();
            onBack();
          }}
          iconStart={<ArrowLeft className="w-4 h-4 rtl-flip" />}
        >
          {t('challenges.backToList')}
        </Button>
        <span className="text-xs text-[var(--text-muted)]">
          {localizeDigits(config.includeJokers ? 54 : 52, settings.numeralStyle)}{' '}
          {t('challenge.dop.cardsCount')}
        </span>
      </div>

      {phase === 'setup' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Configuration column */}
          <Card className="lg:col-span-7 space-y-5">
            <div>
              <h2 className="text-xl font-bold text-[var(--text-primary)]">
                {t('challenge.deck-of-pain.title')}
              </h2>
              <p className="text-sm text-[var(--text-secondary)] mt-1">
                {difficultyRuleSummary}
              </p>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                {t('challenge.dop.difficultyLabel')}
              </span>
              <SegmentedControl<DeckOfPainDifficulty>
                ariaLabel={t('challenge.dop.difficultyLabel')}
                value={activeDifficulty}
                fullWidth
                onChange={(difficulty) => setConfig((prev) => ({ ...prev, difficulty }))}
                options={DECK_OF_PAIN_DIFFICULTIES.map((diff) => ({
                  value: diff,
                  label: t(`challenge.dop.difficulty.${diff}`),
                }))}
              />
            </div>

            <CardDivider />

            {/* 4 Standard Suits — symbol only */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(['spades', 'hearts', 'diamonds', 'clubs'] as const).map((suit) => (
                <ExerciseSelectField
                  key={suit}
                  id={`dop-suit-${suit}`}
                  ariaLabel={t(`challenge.suit.${suit}`)}
                  inlineIcon={<SuitSvg suit={suit} className={`w-5 h-5 ${suitSetupColorClass(suit)}`} />}
                  value={config.suitExercises[suit]}
                  exercises={exercises}
                  onChange={(exerciseId) =>
                    setConfig((prev) => {
                      const nextExercises = { ...prev.suitExercises, [suit]: exerciseId };
                      return {
                        ...prev,
                        suitExercises: nextExercises,
                        suitUnits: {
                          spades: getExerciseUnit(nextExercises.spades),
                          hearts: getExerciseUnit(nextExercises.hearts),
                          diamonds: getExerciseUnit(nextExercises.diamonds),
                          clubs: getExerciseUnit(nextExercises.clubs),
                        },
                      };
                    })
                  }
                />
              ))}
            </div>

            <CardDivider />

            {/* Independent Joker Customization */}
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <span className="text-sm font-semibold text-[var(--text-primary)] block">
                    {t('challenge.dop.includeJokers')}
                  </span>
                  <span className="text-xs text-[var(--text-muted)]">
                    {t('challenge.dop.jokerCustomDesc')}
                  </span>
                </div>
                <Toggle
                  checked={config.includeJokers}
                  onChange={(includeJokers) => setConfig((prev) => ({ ...prev, includeJokers }))}
                  ariaLabel={t('challenge.dop.includeJokers')}
                />
              </div>

              {config.includeJokers && (
                <div className="space-y-4 pt-1">
                  {([0, 1] as const).map((idx) => {
                    const jokerCfg = resolvedJokers[idx];
                    const jNum = (idx === 0 ? 1 : 2) as 1 | 2;
                    const quickPresets = jokerCfg.unit === 'seconds' ? QUICK_SECONDS : QUICK_REPS;

                    return (
                      <div
                        key={jNum}
                        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/45 p-4 space-y-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <SuitSvg
                              suit="joker"
                              className={`w-5 h-5 ${suitSetupColorClass('joker', jNum)}`}
                            />
                            <h3 className="text-sm font-bold text-[var(--text-primary)]">
                              {jNum === 1
                                ? t('challenge.dop.joker1Title')
                                : t('challenge.dop.joker2Title')}
                            </h3>
                          </div>
                          <span className="font-num text-xs font-semibold text-[var(--text-secondary)]">
                            {localizeDigits(jokerCfg.value, settings.numeralStyle)}{' '}
                            {getUnitLabel(jokerCfg.unit)}
                          </span>
                        </div>

                        {/* Exercise selector strictly matched to counting unit (seconds = isometric only, reps = dynamic only) */}
                        <ExerciseSelectField
                          id={`dop-joker-${jNum}-ex`}
                          label={t('challenge.dop.jokerExercise')}
                          labelIcon={
                            <SuitSvg
                              suit="joker"
                              className={`w-4 h-4 ${suitSetupColorClass('joker', jNum)}`}
                            />
                          }
                          value={jokerCfg.exerciseId}
                          exercises={
                            jokerCfg.unit === 'seconds' ? isometricExercises : dynamicExercises
                          }
                          onChange={(exerciseId) => updateJoker(idx, { exerciseId })}
                        />

                        {/* Unit toggle + Custom numeric value */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                          <div className="space-y-1.5">
                            <span className="text-xs font-medium text-[var(--text-secondary)]">
                              {t('challenge.dop.jokerUnit')}
                            </span>
                            <SegmentedControl<CardValueUnit>
                              ariaLabel={t('challenge.dop.jokerUnit')}
                              value={jokerCfg.unit}
                              fullWidth
                              onChange={(unit) => updateJoker(idx, { unit })}
                              options={[
                                { value: 'reps', label: t('challenges.repsUnit') },
                                { value: 'seconds', label: t('challenge.dop.unitSeconds') },
                              ]}
                            />
                          </div>

                          <label className="space-y-1.5 text-xs font-medium text-[var(--text-secondary)]">
                            <span>
                              {jokerCfg.unit === 'seconds'
                                ? t('challenge.dop.jokerHoldSeconds')
                                : t('challenge.dop.jokerReps')}
                            </span>
                            <input
                              type="number"
                              min={1}
                              max={500}
                              value={jokerCfg.value}
                              onChange={(e) => {
                                const parsed = Math.round(Number(e.target.value));
                                if (Number.isFinite(parsed)) {
                                  updateJoker(idx, {
                                    value: Math.max(1, Math.min(500, parsed)),
                                  });
                                }
                              }}
                              className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm font-num font-bold text-[var(--text-primary)]"
                            />
                          </label>
                        </div>

                        {/* Quick numeric preset buttons */}
                        <div className="flex flex-wrap gap-1.5">
                          {quickPresets.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => updateJoker(idx, { value: preset })}
                              className={`yal-focus min-h-[34px] px-3 rounded-lg text-xs font-num font-semibold border transition-colors cursor-pointer ${
                                jokerCfg.value === preset
                                  ? 'bg-[var(--accent)] text-[var(--accent-foreground)] border-[var(--accent)]'
                                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--text-muted)]'
                              }`}
                            >
                              {localizeDigits(preset, settings.numeralStyle)}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-3 pt-2">
              <Button
                variant="secondary"
                size="lg"
                className="w-full sm:w-auto sm:min-w-[144px]"
                disabled={savingConfig}
                onClick={() => void handleSaveConfig()}
                iconStart={<Save className="w-4 h-4" />}
              >
                {t('challenge.dop.saveConfig')}
              </Button>
              <Button
                variant="primary"
                size="lg"
                className="w-full min-w-0"
                iconStart={<Play className="w-5 h-5" />}
                onClick={() => void handleStart()}
              >
                {t('challenges.start')}
              </Button>
            </div>
          </Card>

          {/* Live Playing Card Preview column */}
          <Card className="lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                {t('challenge.dop.deckPreview')}
              </h3>
              <span className="text-xs text-[var(--text-muted)]">
                {localizeDigits(config.includeJokers ? 54 : 52, settings.numeralStyle)}{' '}
                {t('challenge.dop.cardsCount')}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {previewSuitCards.map((card) => (
                <PlayingCardVisual
                  key={card.id}
                  card={card}
                  size="compact"
                  exerciseName={getExerciseName(card.exerciseId)}
                  suitLabel={getSuitCardLabel(card)}
                  unitLabel={getUnitLabel(card.unit)}
                  numeralStyle={settings.numeralStyle}
                  language={settings.language}
                />
              ))}
            </div>

            {config.includeJokers && (
              <>
                <CardDivider />
                <div className="space-y-2.5">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    {t('challenge.dop.jokerPreview')}
                  </span>
                  <div className="grid grid-cols-2 gap-3">
                    {([0, 1] as const).map((idx) => {
                      const j = resolvedJokers[idx];
                      const previewCard: PlayingCard = {
                        id: `preview-joker-${idx + 1}`,
                        suit: 'joker',
                        rank: 'JOKER',
                        reps: j.value,
                        unit: j.unit,
                        jokerIndex: (idx + 1) as 1 | 2,
                        exerciseId: j.exerciseId,
                      };
                      return (
                        <PlayingCardVisual
                          key={previewCard.id}
                          card={previewCard}
                          size="compact"
                          exerciseName={getExerciseName(j.exerciseId)}
                          suitLabel={getSuitCardLabel(previewCard)}
                          unitLabel={getUnitLabel(j.unit)}
                          numeralStyle={settings.numeralStyle}
                          language={settings.language}
                        />
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </Card>
        </div>
      )}

      {phase === 'countdown' && (
        <Card className="py-16 flex flex-col items-center justify-center gap-4 text-center">
          <p className="text-sm font-medium text-[var(--text-secondary)]">
            {t('challenges.getReady')}
          </p>
          <div
            dir="ltr"
            className="font-num text-8xl font-bold tracking-tight text-[var(--accent)]"
          >
            {localizeDigits(countdownSec, settings.numeralStyle)}
          </div>
        </Card>
      )}

      {phase === 'active' && currentCard && (
        <div className="max-w-xl mx-auto space-y-5">
          {/* HUD Top Metrics */}
          <Card className="space-y-3 py-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-xs text-[var(--text-muted)]">{t('challenges.elapsed')}</div>
                <div
                  dir="ltr"
                  className="font-num text-2xl font-bold text-[var(--text-primary)]"
                >
                  {formatClockMs(elapsedMs, settings.numeralStyle, { showTenths: true })}
                </div>
              </div>
              <div className="text-center">
                <div className="text-xs text-[var(--text-muted)]">
                  {t('challenges.currentCardTime')}
                </div>
                <div dir="ltr" className="font-num text-lg font-semibold text-[var(--accent)]">
                  {formatClockMs(cardElapsedMs, settings.numeralStyle, { showTenths: true })}
                </div>
              </div>
              <div className="text-end">
                <div className="text-xs text-[var(--text-muted)]">{t('challenges.progress')}</div>
                <div className="font-num text-lg font-semibold text-[var(--text-primary)]">
                  {localizeDigits(completedCount, settings.numeralStyle)}/
                  {localizeDigits(totalCards, settings.numeralStyle)}
                </div>
              </div>
            </div>

            <div className="h-2 w-full rounded-full bg-[var(--bg-surface-muted)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>
                {t('challenges.completedLabel')}:{' '}
                <strong className="font-num text-[var(--text-primary)]">
                  {localizeDigits(completedCount, settings.numeralStyle)}
                </strong>
              </span>
              <span>
                {t('challenges.remaining')}:{' '}
                <strong className="font-num text-[var(--text-primary)]">
                  {localizeDigits(remainingCards, settings.numeralStyle)}
                </strong>
              </span>
            </div>
          </Card>

          {/* Standard Playing Card Focal Anchor */}
          <div className="py-1">
            <PlayingCardVisual
              key={currentCard.id}
              card={currentCard}
              size="hero"
              stacked
              remainingCards={remainingCards}
              animateDeal
              exerciseName={getExerciseName(currentCard.exerciseId)}
              suitLabel={getSuitCardLabel(currentCard)}
              unitLabel={getUnitLabel(currentCard.unit)}
              numeralStyle={settings.numeralStyle}
              language={settings.language}
              onClick={isPaused ? undefined : handleNextCard}
            />
          </div>

          <p className="text-center text-xs text-[var(--text-muted)]">
            {t('challenge.dop.tapCardHint')}
          </p>

          {/* Controls */}
          <Button
            variant="primary"
            size="lg"
            fullWidth
            className="min-h-[58px] text-base font-bold"
            disabled={isPaused}
            onClick={handleNextCard}
            iconStart={<CheckCircle2 className="w-5 h-5" />}
          >
            {t('challenges.nextCard')}
          </Button>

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
                {t('challenge.deck-of-pain.title')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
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
              <div className="text-xs text-[var(--text-muted)]">{t('challenges.avgPerCard')}</div>
              <div dir="ltr" className="font-num text-xl font-bold text-[var(--text-primary)] mt-0.5">
                {localizeDigits(
                  (summary.avgTimePerCardMs / 1000).toFixed(1),
                  settings.numeralStyle
                )}
                {t('challenges.secUnit')}
              </div>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">
                {summary.totalHoldSeconds > 0
                  ? t('challenge.dop.totalHold')
                  : t('challenges.avgPerRep')}
              </div>
              <div dir="ltr" className="font-num text-xl font-bold text-[var(--text-primary)] mt-0.5">
                {summary.totalHoldSeconds > 0
                  ? `${localizeDigits(summary.totalHoldSeconds, settings.numeralStyle)}${t('challenges.secUnit')}`
                  : `${localizeDigits((summary.avgTimePerRepMs / 1000).toFixed(1), settings.numeralStyle)}${t('challenges.secUnit')}`}
              </div>
            </div>
          </div>

          <CardDivider />

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              {t('challenges.repsByExercise')}
            </h3>
            <div className="divide-y divide-[var(--border-subtle)]">
              {Object.entries(summary.repsByExercise).map(([exId, reps]) => (
                <div key={`rep-${exId}`} className="py-2 flex items-center justify-between text-sm">
                  <span className="text-[var(--text-secondary)]">{getExerciseName(exId)}</span>
                  <span className="font-num font-semibold text-[var(--text-primary)]">
                    {localizeDigits(reps, settings.numeralStyle)} {t('challenges.repsUnit')}
                  </span>
                </div>
              ))}
              {Object.entries(summary.holdSecondsByExercise).map(([exId, secs]) => (
                <div key={`sec-${exId}`} className="py-2 flex items-center justify-between text-sm">
                  <span className="text-[var(--text-secondary)]">{getExerciseName(exId)}</span>
                  <span className="font-num font-semibold text-[#B45309]">
                    {localizeDigits(secs, settings.numeralStyle)} {t('challenge.dop.unitSeconds')}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <CardDivider />

          <ChallengeSplitChart
            title={t('challenges.splitChartTitle')}
            splits={summary.tenCardSplits.map((s) => ({
              label: s.label,
              durationMs: s.totalDurationMs,
              reps: s.totalReps,
            }))}
          />

          <div className="flex flex-wrap gap-3 pt-2">
            <Button
              variant="primary"
              onClick={handleResetToSetup}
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
