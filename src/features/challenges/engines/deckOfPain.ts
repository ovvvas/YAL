import type {
  CardRank,
  CardSuit,
  CardTimingRecord,
  ChallengeEngine,
  ChallengeRunState,
  ChallengeSummary,
  DeckOfPainConfig,
  PlayingCard,
  TenCardSplit,
} from '../types';

const SUITS: readonly Exclude<CardSuit, 'joker'>[] = ['diamonds', 'spades', 'hearts', 'clubs'];
const RANKS: readonly Exclude<CardRank, 'JOKER'>[] = [
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
  'A',
];

export function getRepsForRank(rank: CardRank, jokerReps = 30): number {
  if (rank === 'JOKER') return Math.max(1, Math.min(500, Math.round(jokerReps)));
  if (rank === 'A') return 12;
  if (rank === 'J' || rank === 'Q' || rank === 'K') return 11;
  return Number(rank);
}

/**
 * Reliable PRNG default backed by crypto.getRandomValues when available.
 */
function defaultRandom(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] / 4294967296;
  }
  return Math.random();
}

/**
 * Exact zero-duplicate Fisher-Yates shuffle.
 */
export function shuffleFisherYates<T>(items: readonly T[], rng: () => number = defaultRandom): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = result[i];
    result[i] = result[j];
    result[j] = tmp;
  }
  return result;
}

export function buildDeck(config: DeckOfPainConfig, rng?: () => number): PlayingCard[] {
  const deck: PlayingCard[] = [];
  for (const suit of SUITS) {
    const exerciseId = config.suitExercises[suit];
    for (const rank of RANKS) {
      deck.push({
        id: `${suit}-${rank}`,
        suit,
        rank,
        reps: getRepsForRank(rank, config.jokerReps),
        unit: 'reps',
        exerciseId,
      });
    }
  }
  if (config.includeJokers) {
    for (let j = 1; j <= 2; j += 1) {
      const idx = (j === 1 ? 1 : 2) as 1 | 2;
      const custom = config.jokers?.[j - 1];
      const value = custom
        ? Math.max(1, Math.min(500, Math.round(custom.value) || config.jokerReps || 30))
        : Math.max(1, Math.min(500, Math.round(config.jokerReps) || 30));
      deck.push({
        id: `joker-${j}`,
        suit: 'joker',
        rank: 'JOKER',
        reps: value,
        unit: custom?.unit === 'seconds' ? 'seconds' : 'reps',
        jokerIndex: idx,
        exerciseId: custom?.exerciseId || config.jokerExerciseId,
      });
    }
  }
  return shuffleFisherYates(deck, rng);
}

export function computeTenCardSplits(records: readonly CardTimingRecord[]): TenCardSplit[] {
  const splits: TenCardSplit[] = [];
  for (let start = 0; start < records.length; start += 10) {
    const slice = records.slice(start, start + 10);
    const end = start + slice.length;
    splits.push({
      label: `${start + 1}-${end}`,
      startIndex: start + 1,
      endIndex: end,
      cardCount: slice.length,
      totalDurationMs: slice.reduce((sum, r) => sum + r.durationMs, 0),
      totalReps: slice.reduce((sum, r) => sum + (r.card.unit === 'seconds' ? 0 : r.card.reps), 0),
    });
  }
  return splits;
}

export interface DeckOfPainSummary extends ChallengeSummary {
  records: CardTimingRecord[];
  repsByExercise: Record<string, number>;
  holdSecondsByExercise: Record<string, number>;
  totalHoldSeconds: number;
  avgTimePerCardMs: number;
  avgTimePerRepMs: number;
  tenCardSplits: TenCardSplit[];
}

export class DeckOfPainEngine
  implements ChallengeEngine<DeckOfPainConfig, PlayingCard, DeckOfPainSummary>
{
  readonly id = 'deck-of-pain' as const;
  private _state: ChallengeRunState = 'IDLE';
  private config: DeckOfPainConfig;
  private deck: PlayingCard[] = [];
  private currentIndex = 0;
  private records: CardTimingRecord[] = [];
  private clock: () => number;
  private rng: () => number;

  // Monotonic elapsed time tracking
  private accumulatedMs = 0;
  private lastResumeTs: number | null = null;
  private cardAccumulatedMs = 0;
  private cardLastResumeTs: number | null = null;

  constructor(
    config: DeckOfPainConfig,
    options: { clock?: () => number; rng?: () => number } = {}
  ) {
    this.config = config;
    this.clock = options.clock ?? (() => performance.now());
    this.rng = options.rng ?? defaultRandom;
  }

  get state(): ChallengeRunState {
    return this._state;
  }

  getDeck(): readonly PlayingCard[] {
    return this.deck;
  }

  getRecords(): readonly CardTimingRecord[] {
    return this.records;
  }

  getCurrentIndex(): number {
    return this.currentIndex;
  }

  getElapsedMs(): number {
    if (this._state === 'RUNNING' && this.lastResumeTs !== null) {
      return this.accumulatedMs + Math.max(0, this.clock() - this.lastResumeTs);
    }
    return this.accumulatedMs;
  }

  getCurrentCardElapsedMs(): number {
    if (this._state === 'RUNNING' && this.cardLastResumeTs !== null) {
      return this.cardAccumulatedMs + Math.max(0, this.clock() - this.cardLastResumeTs);
    }
    return this.cardAccumulatedMs;
  }

  configure(config: DeckOfPainConfig): void {
    this.config = config;
    this.reset();
  }

  start(): void {
    const now = this.clock();
    this.deck = buildDeck(this.config, this.rng);
    this.currentIndex = 0;
    this.records = [];
    this.accumulatedMs = 0;
    this.lastResumeTs = now;
    this.cardAccumulatedMs = 0;
    this.cardLastResumeTs = now;
    this._state = 'RUNNING';
  }

  advance(): void {
    if (this._state !== 'RUNNING') return;
    const card = this.deck[this.currentIndex];
    if (!card) return;
    const now = this.clock();
    const cardDuration = this.cardAccumulatedMs + (this.cardLastResumeTs !== null ? Math.max(0, now - this.cardLastResumeTs) : 0);
    const totalElapsed = this.accumulatedMs + (this.lastResumeTs !== null ? Math.max(0, now - this.lastResumeTs) : 0);

    this.records.push({
      index: this.currentIndex,
      card,
      durationMs: cardDuration,
      completedAtMs: totalElapsed,
    });

    this.currentIndex += 1;
    this.cardAccumulatedMs = 0;

    if (this.currentIndex >= this.deck.length) {
      this.accumulatedMs = totalElapsed;
      this.lastResumeTs = null;
      this.cardLastResumeTs = null;
      this._state = 'COMPLETED';
    } else {
      this.cardLastResumeTs = now;
    }
  }

  pause(): void {
    if (this._state !== 'RUNNING') return;
    const now = this.clock();
    this.accumulatedMs = this.getElapsedMs();
    this.cardAccumulatedMs = this.getCurrentCardElapsedMs();
    this.lastResumeTs = null;
    this.cardLastResumeTs = null;
    this._state = 'PAUSED';
    void now;
  }

  resume(): void {
    if (this._state !== 'PAUSED') return;
    const now = this.clock();
    this.lastResumeTs = now;
    this.cardLastResumeTs = now;
    this._state = 'RUNNING';
  }

  finish(): DeckOfPainSummary {
    if (this._state === 'RUNNING') {
      const now = this.clock();
      this.accumulatedMs = this.getElapsedMs();
      this.cardAccumulatedMs = this.getCurrentCardElapsedMs();
      this.lastResumeTs = null;
      this.cardLastResumeTs = null;
      void now;
    }
    this._state = 'COMPLETED';
    return this.getSummary();
  }

  reset(): void {
    this._state = 'IDLE';
    this.deck = [];
    this.currentIndex = 0;
    this.records = [];
    this.accumulatedMs = 0;
    this.lastResumeTs = null;
    this.cardAccumulatedMs = 0;
    this.cardLastResumeTs = null;
  }

  getCurrentStep(): PlayingCard | null {
    if (this._state === 'IDLE' || this._state === 'COMPLETED') return null;
    return this.deck[this.currentIndex] ?? null;
  }

  getSummary(): DeckOfPainSummary {
    const totalElapsedMs = this.getElapsedMs();
    let totalReps = 0;
    let totalHoldSeconds = 0;
    const repsByExercise: Record<string, number> = {};
    const holdSecondsByExercise: Record<string, number> = {};

    for (const r of this.records) {
      if (r.card.unit === 'seconds') {
        totalHoldSeconds += r.card.reps;
        holdSecondsByExercise[r.card.exerciseId] =
          (holdSecondsByExercise[r.card.exerciseId] ?? 0) + r.card.reps;
      } else {
        totalReps += r.card.reps;
        repsByExercise[r.card.exerciseId] =
          (repsByExercise[r.card.exerciseId] ?? 0) + r.card.reps;
      }
    }
    const tenCardSplits = computeTenCardSplits(this.records);
    const avgTimePerCardMs = this.records.length > 0 ? totalElapsedMs / this.records.length : 0;
    const avgTimePerRepMs = totalReps > 0 ? totalElapsedMs / totalReps : 0;

    return {
      challengeId: this.id,
      totalElapsedMs,
      totalReps,
      completedUnits: this.records.length,
      totalUnits: this.deck.length || (this.config.includeJokers ? 54 : 52),
      splits: tenCardSplits.map((s) => ({
        label: s.label,
        durationMs: s.totalDurationMs,
        reps: s.totalReps,
        timestampMs: s.totalDurationMs,
      })),
      records: [...this.records],
      repsByExercise,
      holdSecondsByExercise,
      totalHoldSeconds,
      avgTimePerCardMs,
      avgTimePerRepMs,
      tenCardSplits,
      metrics: {
        avgCardSec: Math.round(avgTimePerCardMs / 100) / 10,
        avgRepSec: Math.round(avgTimePerRepMs / 100) / 10,
        cardsCompleted: this.records.length,
        ...(totalHoldSeconds > 0 ? { totalHoldSeconds } : {}),
      },
    };
  }
}
