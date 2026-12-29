import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, Pause, Play, RotateCcw, Square } from 'lucide-react';
import {
  playCueBeep,
  triggerHaptic,
  wakeLockService,
} from '../../../core/audio/feedbackService';
import { useAppSettings } from '../../../core/context/AppSettingsContext';
import { localizeDigits } from '../../../core/utils/format';
import { Button, Card, CardDivider, SegmentedControl, Toggle, useToast } from '../../../shared/ui';
import type { Exercise } from '../../exercises/types';
import { formatClockMs } from '../../timer/engine/formatClock';
import { DeckOfPainEngine, type DeckOfPainSummary } from '../engines';
import { appendChallengeLog } from '../storage/challengeRepository';
import type { CardSuit, DeckOfPainConfig, PlayingCard } from '../types';
import { ChallengeSplitChart } from './ChallengeSplitChart';
import { ExerciseSelectField } from './ExerciseSelectField';

function SuitSvg({ suit, className }: { suit: CardSuit; className?: string }) {
  if (suit === 'diamonds') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d="M12 2L20 12L12 22L4 12Z" />
      </svg>
    );
  }
  if (suit === 'hearts') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
      </svg>
    );
  }
  if (suit === 'spades') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d="M12 2C9 6.2 4 9.5 4 13.7 4 16.2 6 18 8.3 18c1.3 0 2.5-.6 3.2-1.5-.2 1.8-.9 3.3-2.5 4.5h6c-1.6-1.2-2.3-2.7-2.5-4.5.7.9 1.9 1.5 3.2 1.5 2.3 0 4.3-1.8 4.3-4.3C20 9.5 15 6.2 12 2z" />
      </svg>
    );
  }
  if (suit === 'clubs') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <circle cx="12" cy="7.5" r="4" />
        <circle cx="7.5" cy="13" r="3.8" />
        <circle cx="16.5" cy="13" r="3.8" />
        <path d="M11 13h2v6.2l2 2.8H9l2-2.8z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2l2.6 5.6L21 8.5l-4.5 4.3L17.6 19 12 16l-5.6 3 1.1-6.2L3 8.5l6.4-.9z" />
    </svg>
  );
}

function suitColorClass(suit: CardSuit): string {
  if (suit === 'diamonds' || suit === 'hearts') return 'text-[#DC2626]';
  if (suit === 'joker') return 'text-[var(--accent)]';
  return 'text-[var(--text-primary)]';
}

export interface DeckOfPainRunnerProps {
  exercises: readonly Exercise[];
  onBack: () => void;
  onLogged?: () => void;
}

const DEFAULT_CONFIG: DeckOfPainConfig = {
  suitExercises: {
    diamonds: 'bw-air-squat',
    spades: 'bw-push-up',
    hearts: 'bw-sit-up',
    clubs: 'bw-burpee',
  },
  includeJokers: false,
  jokerExerciseId: 'bw-broad-jump',
  jokerReps: 30,
};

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

  const engineRef = useRef<DeckOfPainEngine | null>(null);
  const startedAtIsoRef = useRef<string>('');
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const exerciseMap = useMemo(() => {
    const map = new Map<string, Exercise>();
    exercises.forEach((ex) => map.set(ex.id, ex));
    return map;
  }, [exercises]);

  const getExerciseName = useCallback(
    (id: string) => exerciseMap.get(id)?.name[settings.language] ?? id,
    [exerciseMap, settings.language]
  );

  // Release wake lock on unmount
  useEffect(() => {
    return () => {
      void wakeLockService.release();
    };
  }, []);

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
        const engine = new DeckOfPainEngine(config);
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
  }, [phase, config]);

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

  const handleNextCard = () => {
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
  };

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
        <Card className="space-y-5">
          <div>
            <h2 className="text-xl font-bold text-[var(--text-primary)]">
              {t('challenge.deck-of-pain.title')}
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              {t('challenge.dop.ruleSummary')}
            </p>
          </div>

          <CardDivider />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(['diamonds', 'spades', 'hearts', 'clubs'] as const).map((suit) => (
              <ExerciseSelectField
                key={suit}
                id={`dop-suit-${suit}`}
                label={t(`challenge.suit.${suit}`)}
                labelIcon={<SuitSvg suit={suit} className={`w-4 h-4 ${suitColorClass(suit)}`} />}
                value={config.suitExercises[suit]}
                exercises={exercises}
                onChange={(exerciseId) =>
                  setConfig((prev) => ({
                    ...prev,
                    suitExercises: { ...prev.suitExercises, [suit]: exerciseId },
                  }))
                }
              />
            ))}
          </div>

          <CardDivider />

          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm font-medium text-[var(--text-primary)]">
                {t('challenge.dop.includeJokers')}
              </span>
              <Toggle
                checked={config.includeJokers}
                onChange={(includeJokers) => setConfig((prev) => ({ ...prev, includeJokers }))}
                ariaLabel={t('challenge.dop.includeJokers')}
              />
            </div>
            {config.includeJokers && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ExerciseSelectField
                  id="dop-joker-ex"
                  label={t('challenge.dop.jokerExercise')}
                  labelIcon={<SuitSvg suit="joker" className="w-4 h-4 text-[var(--accent)]" />}
                  value={config.jokerExerciseId}
                  exercises={exercises}
                  onChange={(jokerExerciseId) =>
                    setConfig((prev) => ({ ...prev, jokerExerciseId }))
                  }
                />
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    {t('challenge.dop.jokerReps')}
                  </span>
                  <SegmentedControl<'20' | '30' | '40' | '50'>
                    ariaLabel={t('challenge.dop.jokerReps')}
                    value={String(config.jokerReps) as '20' | '30' | '40' | '50'}
                    fullWidth
                    onChange={(val) =>
                      setConfig((prev) => ({
                        ...prev,
                        jokerReps: Number(val) as 20 | 30 | 40 | 50,
                      }))
                    }
                    options={[
                      { value: '20', label: localizeDigits(20, settings.numeralStyle) },
                      { value: '30', label: localizeDigits(30, settings.numeralStyle) },
                      { value: '40', label: localizeDigits(40, settings.numeralStyle) },
                      { value: '50', label: localizeDigits(50, settings.numeralStyle) },
                    ]}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="pt-2">
            <Button
              variant="primary"
              size="lg"
              fullWidth
              iconStart={<Play className="w-5 h-5" />}
              onClick={() => setPhase('countdown')}
            >
              {t('challenges.start')}
            </Button>
          </div>
        </Card>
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
        <div className="space-y-4">
          {/* HUD Top Metrics */}
          <Card className="space-y-3">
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
                  {localizeDigits(Math.max(0, totalCards - completedCount), settings.numeralStyle)}
                </strong>
              </span>
            </div>
          </Card>

          {/* Playing Card */}
          <Card className="relative flex flex-col items-center justify-between gap-6 py-8 px-6 min-h-[300px] border-2 border-[var(--border-subtle)]">
            <div className="w-full flex items-center justify-between">
              <div className={`flex items-center gap-1.5 font-num font-bold text-xl ${suitColorClass(currentCard.suit)}`}>
                <span>{currentCard.rank === 'JOKER' ? '★' : currentCard.rank}</span>
                <SuitSvg suit={currentCard.suit} className="w-5 h-5" />
              </div>
              <span className="text-xs font-medium text-[var(--text-muted)]">
                {t(`challenge.suit.${currentCard.suit}`)}
              </span>
            </div>

            <div className="flex flex-col items-center text-center gap-3">
              <SuitSvg
                suit={currentCard.suit}
                className={`w-16 h-16 ${suitColorClass(currentCard.suit)}`}
              />
              <div className="font-num text-6xl font-bold tracking-tight text-[var(--text-primary)]">
                {localizeDigits(currentCard.reps, settings.numeralStyle)}
              </div>
              <div className="text-sm text-[var(--text-muted)]">
                {t('challenges.repsUnit')}
              </div>
              <div className="text-lg font-semibold text-[var(--text-primary)] mt-1">
                {getExerciseName(currentCard.exerciseId)}
              </div>
            </div>

            <div className="w-full flex items-center justify-end">
              <div className={`flex items-center gap-1.5 font-num font-bold text-xl rotate-180 ${suitColorClass(currentCard.suit)}`}>
                <span>{currentCard.rank === 'JOKER' ? '★' : currentCard.rank}</span>
                <SuitSvg suit={currentCard.suit} className="w-5 h-5" />
              </div>
            </div>
          </Card>

          {/* Controls */}
          <Button
            variant="primary"
            size="lg"
            fullWidth
            className="min-h-[56px] text-base"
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
              <div className="text-xs text-[var(--text-muted)]">{t('challenges.avgPerRep')}</div>
              <div dir="ltr" className="font-num text-xl font-bold text-[var(--text-primary)] mt-0.5">
                {localizeDigits(
                  (summary.avgTimePerRepMs / 1000).toFixed(1),
                  settings.numeralStyle
                )}
                {t('challenges.secUnit')}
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
                <div key={exId} className="py-2 flex items-center justify-between text-sm">
                  <span className="text-[var(--text-secondary)]">{getExerciseName(exId)}</span>
                  <span className="font-num font-semibold text-[var(--text-primary)]">
                    {localizeDigits(reps, settings.numeralStyle)} {t('challenges.repsUnit')}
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
