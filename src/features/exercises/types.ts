import type { EquipmentId } from '../equipment/types';

export type ExerciseCategory =
  | 'strength'
  | 'cardio'
  | 'core'
  | 'plyometric'
  | 'mobility'
  | 'gymnastics';

export type ExerciseDifficulty = 'beginner' | 'intermediate' | 'advanced';

export type MuscleGroup =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'core'
  | 'full-body';

export type ExerciseTrackingType = 'reps' | 'time' | 'distance' | 'calories';

export interface Exercise {
  id: string;
  name: { fa: string; en: string };
  description: { fa: string; en: string };
  category: ExerciseCategory;
  difficulty: ExerciseDifficulty;
  primaryMuscles: MuscleGroup[];
  secondaryMuscles: MuscleGroup[];
  equipmentRequired: EquipmentId[];
  equipmentOptional?: EquipmentId[];
  trackingType: ExerciseTrackingType;
  isCustom?: boolean;
  tags?: string[];
}

export interface ExerciseQuery {
  availableOnly?: boolean;
  ownedEquipmentIds?: readonly EquipmentId[];
  equipmentIds?: readonly EquipmentId[];
  includeBodyweightInEquipmentFilter?: boolean;
  muscles?: readonly MuscleGroup[];
  category?: ExerciseCategory;
  difficulty?: ExerciseDifficulty;
  search?: string;
  customOnly?: boolean;
}

export const EXERCISE_CATEGORIES: readonly ExerciseCategory[] = [
  'strength',
  'cardio',
  'core',
  'plyometric',
  'mobility',
  'gymnastics',
] as const;

export const EXERCISE_DIFFICULTIES: readonly ExerciseDifficulty[] = [
  'beginner',
  'intermediate',
  'advanced',
] as const;

export const MUSCLE_GROUPS: readonly MuscleGroup[] = [
  'full-body',
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'quads',
  'hamstrings',
  'glutes',
  'calves',
  'core',
] as const;

export const TRACKING_TYPES: readonly ExerciseTrackingType[] = [
  'reps',
  'time',
  'distance',
  'calories',
] as const;
