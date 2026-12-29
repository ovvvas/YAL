import type { EquipmentId } from '../equipment/types';
import type { TimerConfig, TimerSplit } from '../timer/engine/types';

export type WodCategory = 'crossfit_verified' | 'community' | 'fun' | 'custom';
export type WodCategoryTab =
  | 'all'
  | 'crossfit_verified'
  | 'community'
  | 'fun'
  | 'equipment_matched'
  | 'difficulty_tiered';

export type WodDifficulty = 'beginner' | 'intermediate' | 'advanced' | 'rx';
export type WodFormat = 'for_time' | 'amrap' | 'emom' | 'tabata' | 'chipper' | 'custom';

export interface WodBlock {
  exerciseId: string;
  reps?: number | string;
  durationSec?: number;
  distanceMeters?: number;
  notes?: { fa: string; en: string };
}

export interface Wod {
  id: string;
  title: { fa: string; en: string };
  description?: { fa: string; en: string };
  category: WodCategory;
  difficulty: WodDifficulty;
  format: WodFormat;
  estimatedMinutes: number;
  timeCapMinutes?: number;
  equipmentNeeded: EquipmentId[];
  blocks: WodBlock[];
  scalingOptions?: {
    beginner?: string;
    intermediate?: string;
  };
  isFavorite?: boolean;
  timerConfigOverride?: TimerConfig;
  roundsLabel?: { fa: string; en: string };
}

export interface WorkoutLogEntry {
  id: string;
  wodId: string;
  wodTitle: { fa: string; en: string };
  source: 'library' | 'quick-generator';
  category: WodCategory;
  difficulty: WodDifficulty;
  format: WodFormat;
  startedAt: string;
  endedAt: string;
  totalElapsedMs: number;
  roundsCompleted: number;
  splits: TimerSplit[];
  hitTimeCap?: boolean;
}
