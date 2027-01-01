import { isExerciseAvailable, isIsometricExercise } from '../exercises/exerciseService';
import type { Exercise } from '../exercises/types';
import type { EquipmentId } from '../equipment/types';
import type { Wod, WodBlock, WodDifficulty, WodFormat } from '../wods/types';

export type QuickFocus = 'full-body' | 'upper' | 'lower' | 'core' | 'conditioning';
export type QuickDuration = 5 | 10 | 15 | 20 | 30 | 45;

export interface QuickWorkoutRequest {
  durationMinutes: QuickDuration;
  difficulty: Exclude<WodDifficulty, 'rx'>;
  focus: QuickFocus;
  equipmentIds: readonly EquipmentId[];
  seed?: number;
}

type MovementPattern = 'push' | 'pull' | 'lower' | 'hinge' | 'core' | 'cardio' | 'mobility';

/** Seeded Mulberry32 PRNG for deterministic, reproducible shuffles. */
function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function classifyMovementPattern(exercise: Exercise): MovementPattern {
  const primary = exercise.primaryMuscles;
  if (exercise.category === 'mobility') return 'mobility';
  if (exercise.category === 'cardio') return 'cardio';
  if (exercise.category === 'core') return 'core';
  if (primary.includes('hamstrings') || (exercise.tags ?? []).includes('hinge')) {
    return 'hinge';
  }
  if (primary.includes('back') || primary.includes('biceps')) {
    return 'pull';
  }
  if (primary.includes('chest') || primary.includes('shoulders') || primary.includes('triceps')) {
    return 'push';
  }
  if (primary.includes('quads') || primary.includes('glutes') || primary.includes('calves')) {
    return 'lower';
  }
  if (primary.includes('core')) return 'core';
  return 'cardio';
}

function matchesDifficulty(
  exercise: Exercise,
  target: Exclude<WodDifficulty, 'rx'>
): boolean {
  if (target === 'beginner') {
    return exercise.difficulty === 'beginner';
  }
  if (target === 'intermediate') {
    return exercise.difficulty === 'beginner' || exercise.difficulty === 'intermediate';
  }
  return true;
}

function matchesFocus(exercise: Exercise, focus: QuickFocus): boolean {
  if (focus === 'full-body') return exercise.category !== 'mobility';
  if (focus === 'upper') {
    return (
      exercise.primaryMuscles.some((m) =>
        ['chest', 'back', 'shoulders', 'biceps', 'triceps'].includes(m)
      )
    );
  }
  if (focus === 'lower') {
    return exercise.primaryMuscles.some((m) =>
      ['quads', 'hamstrings', 'glutes', 'calves'].includes(m)
    );
  }
  if (focus === 'core') {
    return exercise.category === 'core' || exercise.primaryMuscles.includes('core');
  }
  // conditioning
  return (
    exercise.category === 'cardio' ||
    exercise.category === 'plyometric' ||
    exercise.primaryMuscles.includes('full-body')
  );
}

function pickFormat(duration: QuickDuration, focus: QuickFocus, rng: () => number): WodFormat {
  if (duration === 5) {
    return focus === 'core' || rng() < 0.55 ? 'tabata' : 'amrap';
  }
  if (duration === 10) {
    const roll = rng();
    if (roll < 0.35) return 'emom';
    if (roll < 0.7) return 'amrap';
    return 'tabata';
  }
  if (duration === 15 || duration === 20) {
    const roll = rng();
    if (roll < 0.4) return 'amrap';
    if (roll < 0.75) return 'for_time';
    return 'emom';
  }
  // 30 or 45 minutes
  const roll = rng();
  if (roll < 0.45) return 'for_time';
  if (roll < 0.75) return 'emom';
  return 'amrap';
}

function desiredExerciseCount(duration: QuickDuration, format: WodFormat): number {
  if (format === 'tabata') return duration <= 5 ? 2 : 4;
  if (duration <= 5) return 3;
  if (duration <= 10) return 3;
  if (duration <= 20) return 4;
  if (duration <= 30) return 5;
  return 6;
}

function scalePrescription(
  exercise: Exercise,
  format: WodFormat,
  difficulty: Exclude<WodDifficulty, 'rx'>,
  duration: QuickDuration
): WodBlock {
  const diffMult = difficulty === 'beginner' ? 0.75 : difficulty === 'intermediate' ? 1 : 1.3;

  if (format === 'tabata') {
    return { exerciseId: exercise.id, durationSec: 20 };
  }

  if (isIsometricExercise(exercise)) {
    const baseSec = format === 'emom' ? 35 : difficulty === 'beginner' ? 25 : difficulty === 'intermediate' ? 35 : 45;
    return {
      exerciseId: exercise.id,
      durationSec: Math.round(baseSec / 5) * 5,
    };
  }

  if (exercise.trackingType === 'distance') {
    const meters = difficulty === 'beginner' ? 20 : difficulty === 'intermediate' ? 30 : 40;
    return { exerciseId: exercise.id, distanceMeters: meters };
  }

  // Rep-based scaling
  let baseReps = 12;
  if (exercise.category === 'cardio') baseReps = 18;
  else if (exercise.category === 'gymnastics' || exercise.id === 'bw-burpee') baseReps = 8;
  else if (exercise.category === 'core') baseReps = 15;
  else if (exercise.category === 'plyometric') baseReps = 10;

  if (format === 'emom') {
    baseReps = Math.max(6, Math.round(baseReps * 0.85));
  } else if (format === 'for_time' && duration >= 30) {
    baseReps = Math.round(baseReps * 1.15);
  }

  const scaledReps = Math.max(5, Math.round((baseReps * diffMult) / 1));
  return { exerciseId: exercise.id, reps: scaledReps };
}

/**
 * Generates a balanced, equipment-safe executable Wod in <1ms.
 */
export function generateQuickWorkout(
  allExercises: readonly Exercise[],
  request: QuickWorkoutRequest
): Wod {
  const { durationMinutes, difficulty, focus, equipmentIds, seed = Date.now() } = request;
  const rng = createSeededRng(seed);
  const ownedSet = new Set<string>(equipmentIds);

  // 1. Strict equipment compatibility filter
  const availablePool = allExercises.filter((ex) => isExerciseAvailable(ex, ownedSet));

  // 2. Focus + difficulty narrowing with safe fallbacks so generator never returns empty
  let candidatePool = availablePool.filter(
    (ex) => matchesDifficulty(ex, difficulty) && matchesFocus(ex, focus)
  );
  if (candidatePool.length < 3) {
    candidatePool = availablePool.filter((ex) => matchesFocus(ex, focus));
  }
  if (candidatePool.length < 3) {
    candidatePool = availablePool.filter((ex) => matchesDifficulty(ex, difficulty));
  }
  if (candidatePool.length === 0) {
    candidatePool = availablePool;
  }

  // 3. Pick format & target exercise count
  const format = pickFormat(durationMinutes, focus, rng);
  const targetCount = Math.min(desiredExerciseCount(durationMinutes, format), candidatePool.length);

  // 4. Bucket by movement pattern and pick in round-robin order so no redundant consecutive patterns occur
  const buckets = new Map<MovementPattern, Exercise[]>();
  for (const ex of shuffleWithRng(candidatePool, rng)) {
    const pattern = classifyMovementPattern(ex);
    const list = buckets.get(pattern) ?? [];
    list.push(ex);
    buckets.set(pattern, list);
  }

  const preferredOrder: MovementPattern[] =
    focus === 'upper'
      ? ['push', 'pull', 'core', 'cardio', 'lower', 'hinge', 'mobility']
      : focus === 'lower'
        ? ['lower', 'hinge', 'cardio', 'core', 'push', 'pull', 'mobility']
        : focus === 'core'
          ? ['core', 'cardio', 'lower', 'push', 'pull', 'hinge', 'mobility']
          : ['lower', 'push', 'pull', 'cardio', 'core', 'hinge', 'mobility'];

  const activePatterns = shuffleWithRng(
    preferredOrder.filter((p) => (buckets.get(p)?.length ?? 0) > 0),
    rng
  );

  const selected: Exercise[] = [];
  const usedIds = new Set<string>();
  let lastPattern: MovementPattern | null = null;
  let guard = 0;

  while (selected.length < targetCount && guard < 40) {
    guard += 1;
    // First try patterns different from lastPattern to prevent redundant back-to-back moves
    const nextPattern =
      activePatterns.find((p) => p !== lastPattern && (buckets.get(p)?.length ?? 0) > 0) ??
      activePatterns.find((p) => (buckets.get(p)?.length ?? 0) > 0);

    if (!nextPattern) break;
    const bucket = buckets.get(nextPattern)!;
    const pick = bucket.shift();
    if (!pick || usedIds.has(pick.id)) continue;

    usedIds.add(pick.id);
    selected.push(pick);
    lastPattern = nextPattern;
  }

  // Fallback fill if needed
  if (selected.length < targetCount) {
    for (const ex of shuffleWithRng(availablePool, rng)) {
      if (selected.length >= targetCount) break;
      if (!usedIds.has(ex.id)) {
        usedIds.add(ex.id);
        selected.push(ex);
      }
    }
  }

  // 5. Build blocks & equipmentNeeded
  const blocks: WodBlock[] = selected.map((ex) =>
    scalePrescription(ex, format, difficulty, durationMinutes)
  );
  const equipmentNeededSet = new Set<EquipmentId>();
  selected.forEach((ex) => ex.equipmentRequired.forEach((eq) => equipmentNeededSet.add(eq)));

  // 6. Compute format-specific rounds / timer override
  const focusLabelEn: Record<QuickFocus, string> = {
    'full-body': 'Full Body',
    upper: 'Upper Body',
    lower: 'Lower Body',
    core: 'Core Focus',
    conditioning: 'Conditioning',
  };
  const focusLabelFa: Record<QuickFocus, string> = {
    'full-body': 'کل بدن',
    upper: 'بالاتنه',
    lower: 'پایین‌تنه',
    core: 'میان‌تنه',
    conditioning: 'آمادگی هوازی',
  };

  let roundsLabel: { en: string; fa: string } | undefined;
  let timerConfigOverride: Wod['timerConfigOverride'];
  let timeCapMinutes: number | undefined;

  if (format === 'for_time') {
    const rounds = durationMinutes <= 15 ? 3 : durationMinutes <= 25 ? 4 : 5;
    roundsLabel = { en: `${rounds} rounds`, fa: `${rounds} راند` };
    timeCapMinutes = durationMinutes;
  } else if (format === 'tabata') {
    const sets = durationMinutes <= 5 ? 1 : Math.min(4, Math.max(2, Math.floor(durationMinutes / 5)));
    const rounds = durationMinutes <= 5 ? 8 : 6;
    timerConfigOverride = {
      mode: 'tabata',
      workSec: 20,
      restSec: 10,
      rounds,
      sets,
      restBetweenSetsSec: 45,
    };
  } else if (format === 'emom') {
    timerConfigOverride = {
      mode: 'emom',
      intervalSec: 60,
      rounds: durationMinutes,
    };
  }

  return {
    id: `quick-${durationMinutes}-${difficulty}-${focus}-${seed}`,
    title: {
      en: `${durationMinutes}m ${focusLabelEn[focus]}`,
      fa: `${focusLabelFa[focus]} (${durationMinutes} دقیقه)`,
    },
    description: {
      en: `Generated balanced ${difficulty} session using your available equipment.`,
      fa: `تمرین متعادل سطح ${difficulty === 'beginner' ? 'مبتدی' : difficulty === 'intermediate' ? 'متوسط' : 'پیشرفته'} بر اساس تجهیزات موجود شما.`,
    },
    category: 'custom',
    difficulty,
    format,
    estimatedMinutes: durationMinutes,
    timeCapMinutes,
    equipmentNeeded: Array.from(equipmentNeededSet),
    blocks,
    roundsLabel,
    timerConfigOverride,
  };
}
