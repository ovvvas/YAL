export type ChallengeId =
  | 'deck-of-pain'
  | 'juarez-valley'
  | 'ladder'
  | 'mike-tyson'
  | 'greasing-groove'
  | 'wave-after-wave'
  | 'five-hundred'
  | 'persian-push-up'
  | 'haft-khan';

export type ChallengeRunState = 'IDLE' | 'COUNTDOWN' | 'RUNNING' | 'PAUSED' | 'COMPLETED';

export interface ChallengeSplit {
  label: string;
  durationMs: number;
  reps?: number;
  timestampMs: number;
}

export interface ChallengeSummary {
  challengeId: ChallengeId;
  totalElapsedMs: number;
  totalReps: number;
  completedUnits: number;
  totalUnits: number;
  splits: ChallengeSplit[];
  metrics?: Record<string, number | string>;
}

/**
 * Shared contract implemented by every challenge engine (Phases 5–6).
 */
export interface ChallengeEngine<TConfig = unknown, TStep = unknown, TSummary = ChallengeSummary> {
  readonly id: ChallengeId;
  readonly state: ChallengeRunState;
  configure(config: TConfig): void;
  start(): void;
  advance(payload?: unknown): void;
  pause(): void;
  resume(): void;
  finish(): TSummary;
  reset(): void;
  getCurrentStep(): TStep | null;
  getSummary(): TSummary;
}

export interface ChallengeLogEntry {
  id: string;
  challengeId: ChallengeId;
  startedAt: string;
  endedAt: string;
  totalElapsedMs: number;
  totalReps: number;
  completedUnits: number;
  totalUnits: number;
  splits: ChallengeSplit[];
  metrics?: Record<string, number | string>;
}

/* ---------- Deck of Pain Types ---------- */
export type CardSuit = 'diamonds' | 'spades' | 'hearts' | 'clubs' | 'joker';
export type CardRank =
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | 'J'
  | 'Q'
  | 'K'
  | 'A'
  | 'JOKER';

export type CardValueUnit = 'reps' | 'seconds';

export interface JokerCardConfig {
  exerciseId: string;
  value: number; // custom reps or hold seconds (1–500)
  unit: CardValueUnit;
}

export interface PlayingCard {
  id: string;
  suit: CardSuit;
  rank: CardRank;
  reps: number;
  unit?: CardValueUnit; // defaults to 'reps'
  jokerIndex?: 1 | 2;
  exerciseId: string;
}

export interface CardTimingRecord {
  index: number; // 0-based order drawn
  card: PlayingCard;
  durationMs: number;
  completedAtMs: number;
}

export interface TenCardSplit {
  label: string; // e.g. "1-10", "11-20"
  startIndex: number;
  endIndex: number;
  cardCount: number;
  totalDurationMs: number;
  totalReps: number;
}

export type DeckOfPainDifficulty = 'beginner' | 'standard' | 'advanced' | 'pahlavan';

export interface DeckOfPainConfig {
  difficulty?: DeckOfPainDifficulty;
  suitExercises: {
    diamonds: string;
    spades: string;
    hearts: string;
    clubs: string;
  };
  suitUnits?: Partial<Record<Exclude<CardSuit, 'joker'>, CardValueUnit>>;
  includeJokers: boolean;
  jokerExerciseId: string;
  jokerReps: number;
  jokers?: [JokerCardConfig, JokerCardConfig];
}

/* ---------- Greasing the Groove Types ---------- */
export interface GtgExerciseTarget {
  exerciseId: string;
  targetSets: number;
  repsPerSet: number;
  completedSets: number;
  lastLoggedAt: string | null;
}

export interface GtgDailySession {
  dateKey: string; // YYYY-MM-DD
  reminderIntervalMin: number;
  targets: GtgExerciseTarget[];
  updatedAt: string;
}
