import type { ChallengeId, ChallengeLogEntry, ChallengeSplit } from '../challenges/types';
import type { MuscleGroup } from '../exercises/types';
import type { TimerMode, TimerSplit } from '../timer/engine/types';
import type { WorkoutLogEntry } from '../wods/types';

export type GenderOption = 'prefer-not-to-say' | 'female' | 'male' | 'other';
export type WeeklyGoalMode = 'minutes' | 'days';

export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';

export interface UserProfile {
  displayName: string;
  heightCm: number | null;
  currentWeightKg: number | null;
  targetWeightKg: number | null;
  age: number | null;
  gender: GenderOption;
  activityLevel?: ActivityLevel;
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

export interface StrengthLogEntry {
  id: string;
  dateKey: string; // YYYY-MM-DD
  exerciseId: string;
  exerciseName: { fa: string; en: string };
  muscleGroup: MuscleGroup;
  sets: number;
  reps: number;
  weightKg: number; // Always persisted in kg; converted to lbs for Imperial display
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
export type ProgressRange = '7d' | '30d' | '90d' | '6m' | '1y' | 'all';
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

/* -------------------------------------------------------------------------- */
/*                     Analytical Dashboard & Typed Goals                     */
/* -------------------------------------------------------------------------- */

export enum GoalType {
  BODY_WEIGHT = 'BODY_WEIGHT',
  BODY_BMI = 'BODY_BMI',
  STRENGTH_1RM = 'STRENGTH_1RM',
  WEEKLY_FREQUENCY = 'WEEKLY_FREQUENCY',
  TRAINING_VOLUME = 'TRAINING_VOLUME',
  CARDIO_DURATION = 'CARDIO_DURATION',
  CONSISTENCY_STREAK = 'CONSISTENCY_STREAK',
}

export type GoalStatus = 'active' | 'completed' | 'paused' | 'overdue';
export type GoalDirection = 'lose' | 'gain' | 'maintain';

export type GoalUnit =
  | 'kg'
  | 'lbs'
  | 'bmi'
  | 'workouts/week'
  | 'min/week'
  | 'kg/week'
  | 'lbs/week'
  | 'days'
  | 'weeks'
  | 'reps';

export interface TypedGoal {
  id: string;
  type: GoalType;
  label: string;
  unit: GoalUnit;
  direction?: GoalDirection; // Used for BODY_WEIGHT / BODY_BMI
  exerciseId?: string; // Used for STRENGTH_1RM
  exerciseName?: { fa: string; en: string };
  muscleGroup?: MuscleGroup; // Used for TRAINING_VOLUME
  baselineValue: number;
  currentValue: number; // Auto-synced from logs/profile on evaluation
  targetValue: number;
  targetDate?: string; // Optional YYYY-MM-DD deadline
  timeframeLabel?: string; // e.g. "Weekly", "By June"
  status: GoalStatus;
  createdAt: string;
  updatedAt: string;
}

export interface GoalProgressSnapshot {
  goal: TypedGoal;
  currentValue: number;
  hasData: boolean;
  progressPct: number; // 0–100 clamped
  remainingValue: number;
  computedStatus: GoalStatus;
  estimatedWeeksRemaining: number | null;
}

export type MissingMetricField = 'weight' | 'height' | 'age' | 'gender' | 'activityLevel';

export interface BmiResult {
  value: number | null;
  category: BmiCategory | null;
  missingFields: MissingMetricField[];
}

export interface BmrResult {
  value: number | null; // kcal/day
  isNeutralEstimate: boolean; // true when gender is 'other' or 'prefer-not-to-say' (uses midpoint offset)
  missingFields: MissingMetricField[];
}

export interface TdeeResult {
  value: number | null; // kcal/day
  multiplier: number | null;
  activityLevel: ActivityLevel | null;
  missingFields: MissingMetricField[];
}

export interface BodyMetricsSummary {
  bmi: BmiResult;
  bmr: BmrResult;
  tdee: TdeeResult;
  weeklyVolumeKg: number;
  weeklyVolumeByMuscle: Partial<Record<MuscleGroup, number>>;
  consistencyRatePct: number;
  monthlyConsistencyRatePct: number;
  currentStreakWeeks: number;
  currentStreakDays: number;
  activeDaysLast30: number;
}

export interface WeightBmiChartPoint {
  id: string;
  dateKey: string;
  weightKg: number;
  weightDisplay: number; // converted to unitSystem
  bmi: number | null;
  bmiCategory: BmiCategory | null;
  note?: string;
}

export interface StrengthChartPoint {
  id: string;
  dateKey: string;
  estimated1RmKg: number;
  estimated1RmDisplay: number;
  maxWeightKg: number;
  maxWeightDisplay: number;
  reps: number;
  sets: number;
  isPr: boolean;
}

export interface VolumeBarPoint {
  key: string;
  label: string;
  startDateKey: string;
  endDateKey: string;
  totalVolumeDisplay: number;
  totalVolumeKg: number;
  byMuscle: Partial<Record<MuscleGroup, number>>; // display unit
  sessionCount: number;
}

export interface HeatmapDayCell {
  dateKey: string;
  date: Date;
  sessionCount: number;
  totalMinutes: number;
  intensity: 0 | 1 | 2 | 3 | 4;
  isToday: boolean;
  isFuture: boolean;
}

export interface ConsistencyStats {
  weeklyPlannedDays: number;
  weeklyCompletedDays: number;
  weeklyRatePct: number;
  monthlyPlannedDays: number;
  monthlyCompletedDays: number;
  monthlyRatePct: number;
  currentDayStreak: number;
  longestDayStreak: number;
  currentWeekStreak: number;
  activeDaysLast30: number;
}

export interface SessionSummaryStats {
  durationMs: number;
  totalVolumeKg: number;
  totalSets: number;
  hasPr: boolean;
  muscleGroups: MuscleGroup[];
}
