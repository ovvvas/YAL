import { eventBus } from '../../core/events/eventBus';
import { getStorageAdapter } from '../../core/storage/adapters';
import { SEED_EXERCISES } from './seedExercises';
import type { Exercise, ExerciseQuery } from './types';

export const CUSTOM_EXERCISES_STORAGE_KEY = 'yal:exercises:custom';

/**
 * Normalizes Persian & English text for forgiving instant bilingual search.
 */
export function normalizeSearchText(input: string): string {
  return input
    .toLowerCase()
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\u064B-\u065F\u0670]/g, '') // strip Arabic diacritics
    .replace(/[\u200C\u200B]/g, ' ') // normalize ZWNJ/half-space to space
    .replace(/[-_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isExerciseAvailable(
  exercise: Exercise,
  ownedEquipmentIds: ReadonlySet<string>
): boolean {
  if (exercise.equipmentRequired.length === 0) return true;
  return exercise.equipmentRequired.every((eqId) => ownedEquipmentIds.has(eqId));
}

/**
 * Classifies whether an exercise is an isometric/static hold (measured in seconds)
 * vs. a dynamic movement (measured in reps).
 */
export function isIsometricExercise(exercise: Exercise): boolean {
  const tags = exercise.tags ?? [];
  if (tags.includes('isometric')) return true;
  if (
    tags.includes('dynamic') ||
    tags.includes('cardio') ||
    tags.includes('hiit') ||
    tags.includes('warmup') ||
    tags.includes('conditioning')
  ) {
    return false;
  }
  if (exercise.trackingType !== 'time') return false;
  const nameEn = exercise.name.en.toLowerCase();
  return (
    nameEn.includes('hold') ||
    nameEn.includes('wall sit') ||
    nameEn.includes('wall push') ||
    nameEn.includes('dead hang') ||
    nameEn.includes('stretch')
  );
}

export function isDynamicExercise(exercise: Exercise): boolean {
  return !isIsometricExercise(exercise);
}

export function getExerciseCountingUnit(exercise: Exercise): 'reps' | 'seconds' {
  return isIsometricExercise(exercise) ? 'seconds' : 'reps';
}

export function queryExercisesFromList(
  exercises: readonly Exercise[],
  query: ExerciseQuery = {}
): Exercise[] {
  const {
    availableOnly = false,
    ownedEquipmentIds = [],
    equipmentIds = [],
    includeBodyweightInEquipmentFilter = false,
    muscles = [],
    category,
    difficulty,
    search,
    customOnly = false,
  } = query;

  const ownedSet = new Set<string>(ownedEquipmentIds);
  const eqFilterSet = new Set<string>(equipmentIds);
  const normalizedSearch = search ? normalizeSearchText(search) : '';
  const searchTokens = normalizedSearch ? normalizedSearch.split(' ') : [];

  return exercises.filter((exercise) => {
    if (customOnly && !exercise.isCustom) return false;

    if (availableOnly && !isExerciseAvailable(exercise, ownedSet)) {
      return false;
    }

    if (category && exercise.category !== category) return false;
    if (difficulty && exercise.difficulty !== difficulty) return false;

    if (eqFilterSet.size > 0) {
      const isBw = exercise.equipmentRequired.length === 0;
      const matchesEq = exercise.equipmentRequired.some((id) => eqFilterSet.has(id));
      const allowBw = includeBodyweightInEquipmentFilter && isBw;
      if (!matchesEq && !allowBw) return false;
    }

    if (muscles.length > 0) {
      const hasMuscle = muscles.some(
        (m) => exercise.primaryMuscles.includes(m) || exercise.secondaryMuscles.includes(m)
      );
      if (!hasMuscle) return false;
    }

    if (searchTokens.length > 0) {
      const haystack = normalizeSearchText(
        [
          exercise.name.en,
          exercise.name.fa,
          exercise.description.en,
          exercise.description.fa,
          ...(exercise.tags ?? []),
        ].join(' ')
      );
      if (!searchTokens.every((token) => haystack.includes(token))) {
        return false;
      }
    }

    return true;
  });
}

function isValidExercise(raw: unknown): raw is Exercise {
  if (!raw || typeof raw !== 'object') return false;
  const ex = raw as Partial<Exercise>;
  return (
    typeof ex.id === 'string' &&
    !!ex.name &&
    typeof ex.name.en === 'string' &&
    typeof ex.name.fa === 'string' &&
    Array.isArray(ex.primaryMuscles) &&
    Array.isArray(ex.equipmentRequired)
  );
}

export async function loadCustomExercises(): Promise<Exercise[]> {
  try {
    const adapter = await getStorageAdapter();
    const raw = await adapter.get<unknown>(CUSTOM_EXERCISES_STORAGE_KEY);
    if (!Array.isArray(raw)) return [];
    return raw.filter(isValidExercise).map((ex) => ({ ...ex, isCustom: true }));
  } catch {
    return [];
  }
}

export async function saveCustomExercises(customList: Exercise[]): Promise<void> {
  const adapter = await getStorageAdapter();
  const normalized = customList.map((ex) => ({ ...ex, isCustom: true }));
  await adapter.set(CUSTOM_EXERCISES_STORAGE_KEY, normalized);
  eventBus.emit('exercises:updated', { customCount: normalized.length });
}

export async function upsertCustomExercise(exercise: Exercise): Promise<Exercise[]> {
  const current = await loadCustomExercises();
  const clean: Exercise = { ...exercise, isCustom: true };
  const idx = current.findIndex((item) => item.id === clean.id);
  const next = idx >= 0 ? current.map((item, i) => (i === idx ? clean : item)) : [clean, ...current];
  await saveCustomExercises(next);
  return next;
}

export async function deleteCustomExercise(id: string): Promise<Exercise[]> {
  const current = await loadCustomExercises();
  const next = current.filter((item) => item.id !== id);
  await saveCustomExercises(next);
  return next;
}

export async function loadAllExercises(): Promise<Exercise[]> {
  const custom = await loadCustomExercises();
  return [...custom, ...SEED_EXERCISES];
}

/**
 * Authoritative async & sync query API consumed by Phase 3 UI, Phase 4 (WODs/Quick Workout),
 * and Phase 5 (Challenges).
 */
export const exerciseService = {
  getSeedExercises(): readonly Exercise[] {
    return SEED_EXERCISES;
  },

  async getAll(): Promise<Exercise[]> {
    return loadAllExercises();
  },

  async getById(id: string): Promise<Exercise | undefined> {
    const all = await loadAllExercises();
    return all.find((ex) => ex.id === id);
  },

  async query(params: ExerciseQuery = {}): Promise<Exercise[]> {
    const all = await loadAllExercises();
    return queryExercisesFromList(all, params);
  },

  querySync(exercises: readonly Exercise[], params: ExerciseQuery = {}): Exercise[] {
    return queryExercisesFromList(exercises, params);
  },

  isAvailable(exercise: Exercise, ownedEquipmentIds: readonly string[]): boolean {
    return isExerciseAvailable(exercise, new Set(ownedEquipmentIds));
  },
};
