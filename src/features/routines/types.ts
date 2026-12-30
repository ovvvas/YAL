import type { ExerciseDifficulty, MuscleGroup } from '../exercises/types';

export type RoutineGoal = 'strength' | 'hypertrophy' | 'endurance' | 'mobility';

export type RoutineIconId =
  | 'dumbbell'
  | 'flame'
  | 'zap'
  | 'heart'
  | 'shield'
  | 'target'
  | 'activity'
  | 'sparkles';

export interface ExerciseEntry {
  id: string;
  exerciseId: string;
  name: string;
  nameLocalized?: { fa: string; en: string };
  sets: number;
  reps?: number; // omit if time-based
  durationSec?: number; // used for holds / timed intervals
  weight?: number; // optional target load in user's preferred unit or kg
  rpe?: number; // optional 1–10 intensity
  restSec: number;
  notes?: string;
  order: number;
  supersetGroupId?: string;
  muscleGroups?: MuscleGroup[];
}

export interface WorkoutRoutine {
  id: string;
  title: string;
  description: string;
  goal: RoutineGoal;
  color: string; // Hex accent for quick visual scanning
  icon: RoutineIconId;
  difficulty: ExerciseDifficulty;
  estimatedDurationMin: number;
  manualDurationOverride?: boolean;
  exercises: ExerciseEntry[];
  isDraft?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type DayType = 'workout' | 'rest' | 'active_recovery';

export type ActiveRecoveryPreset =
  | 'light_walking'
  | 'stretching_mobility'
  | 'yoga'
  | 'foam_rolling'
  | 'light_cycling_swimming';

export interface ScheduledDay {
  dayOfWeek: 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0=Sun, 1=Mon, ..., 6=Sat
  dayType: DayType;
  routineIds: string[];
  activeRecoveryActivities?: string[];
  recoveryDurationMin?: number;
  notes?: string;
  reminderTime?: string; // HH:mm
}

export type WeekStartDay = 0 | 1 | 6; // 0=Sunday, 1=Monday, 6=Saturday

export interface WeeklySchedule {
  id: string;
  name: string;
  weekStartDay: WeekStartDay;
  isActive: boolean;
  days: ScheduledDay[]; // Always 7 entries covering dayOfWeek 0..6
  /** Single-day overrides keyed by local YYYY-MM-DD so the recurring template stays intact */
  overrides?: Record<string, ScheduledDay>;
}
