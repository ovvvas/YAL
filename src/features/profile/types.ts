import type { ChallengeId, ChallengeLogEntry, ChallengeSplit } from '../challenges/types';
import type { TimerMode, TimerSplit } from '../timer/engine/types';
import type { WorkoutLogEntry } from '../wods/types';

export type GenderOption = 'prefer-not-to-say' | 'female' | 'male' | 'other';
export type WeeklyGoalMode = 'minutes' | 'days';

export interface UserProfile {
  displayName: string;
  heightCm: number | null;
  currentWeightKg: number | null;
  targetWeightKg: number | null;
  age: number | null;
  gender: GenderOption;
  fitnessGoal: string;
  weeklyGoalMode: WeeklyGoalMode;
  weeklyGoalMinutes: number;
  weeklyGoalDays: number;
  updatedAt: string;
}

export interface WeightEntry {
  id: string;
  dateKey: string; // YYYY-MM-DD
  weightKg: number;
  note?: string;
  createdAt: string;
}

export interface TimerLogEntry {
  id: string;
  mode: TimerMode;
  startedAt: string;
  endedAt: string;
  totalElapsedMs: number;
  roundsCompleted: number;
  splits: TimerSplit[];
  hitTimeCap?: boolean;
}

export type HistoryItemKind = 'wod' | 'quick' | 'challenge' | 'timer';

export interface UnifiedHistoryItem {
  id: string;
  kind: HistoryItemKind;
  dateKey: string; // local YYYY-MM-DD
  endedAt: string;
  startedAt: string;
  titleKey?: string;
  titleBilingual?: { fa: string; en: string };
  challengeId?: ChallengeId;
  timerMode?: TimerMode;
  totalElapsedMs: number;
  totalReps: number;
  completedUnits: number;
  totalUnits: number;
  challengeSplits?: ChallengeSplit[];
  timerSplits?: TimerSplit[];
  rawWorkout?: WorkoutLogEntry;
  rawChallenge?: ChallengeLogEntry;
  rawTimer?: TimerLogEntry;
}

export type BmiCategory = 'underweight' | 'normal' | 'overweight' | 'obese';
export type ProgressRange = '7d' | '30d' | '90d' | 'all';
export type ProgressMetric = 'duration' | 'count' | 'volume';

export interface ProgressDataPoint {
  key: string;
  label: string;
  startDate: Date;
  endDate: Date;
  durationMin: number;
  count: number;
  volumeReps: number;
}

export interface WeeklyDayBucket {
  dateKey: string;
  date: Date;
  isToday: boolean;
  items: UnifiedHistoryItem[];
  totalDurationMs: number;
}

export interface WeeklyDurationStats {
  currentWeekMs: number;
  previousWeekMs: number;
  deltaMs: number;
  deltaPct: number | null;
  currentWeekDays: number;
  goalPct: number;
}

export interface ChallengeRecordStats {
  totalCompleted: number;
  countsById: Partial<Record<ChallengeId, number>>;
  fastestDeckOfPainMs: number | null;
  fastestFiveHundredMs: number | null;
  fastestPersianPushUpMs: number | null;
  recentPrs: Array<{
    challengeId: ChallengeId;
    label: 'fastest' | 'reps';
    valueMs?: number;
    valueReps?: number;
    endedAt: string;
  }>;
}
