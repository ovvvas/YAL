import type { Exercise, MuscleGroup } from '../exercises/types';
import { parseLocalDateKey, toLocalDateKey } from '../profile/analytics';
import type { Wod, WodBlock } from '../wods/types';
import type {
  ExerciseEntry,
  ScheduledDay,
  WeekStartDay,
  WeeklySchedule,
  WorkoutRoutine,
} from './types';

export function getOrderedWeekDays(weekStartDay: WeekStartDay): Array<0 | 1 | 2 | 3 | 4 | 5 | 6> {
  return Array.from({ length: 7 }, (_, i) => ((weekStartDay + i) % 7) as 0 | 1 | 2 | 3 | 4 | 5 | 6);
}

/**
 * Estimates total routine duration in minutes from sets, work time, and rest intervals.
 * Assumes ~35s work per rep-based set when durationSec is absent, plus 2 min warmup buffer.
 */
export function estimateRoutineDurationMin(exercises: readonly ExerciseEntry[]): number {
  if (exercises.length === 0) return 0;
  let totalSec = 120; // brief warmup/transition buffer
  for (const ex of exercises) {
    const sets = Math.max(1, ex.sets || 1);
    const workPerSet = ex.durationSec && ex.durationSec > 0 ? ex.durationSec : 35;
    const restPerSet = Math.max(0, ex.restSec ?? 60);
    totalSec += sets * (workPerSet + restPerSet);
  }
  return Math.max(5, Math.round(totalSec / 60));
}

export function normalizeExerciseOrder(exercises: readonly ExerciseEntry[]): ExerciseEntry[] {
  return exercises.map((ex, idx) => ({ ...ex, order: idx }));
}

export function reorderExercises(
  exercises: readonly ExerciseEntry[],
  fromIdx: number,
  toIdx: number
): ExerciseEntry[] {
  if (
    fromIdx === toIdx ||
    fromIdx < 0 ||
    toIdx < 0 ||
    fromIdx >= exercises.length ||
    toIdx >= exercises.length
  ) {
    return [...exercises];
  }
  const next = [...exercises];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return normalizeExerciseOrder(next);
}

export function getRoutineMuscleGroups(
  routine: WorkoutRoutine,
  exercisesById: Map<string, Exercise>
): MuscleGroup[] {
  const set = new Set<MuscleGroup>();
  for (const entry of routine.exercises) {
    if (entry.muscleGroups && entry.muscleGroups.length > 0) {
      entry.muscleGroups.forEach((m) => set.add(m));
    } else {
      const ex = exercisesById.get(entry.exerciseId);
      ex?.primaryMuscles.forEach((m) => set.add(m));
    }
  }
  return [...set];
}

/**
 * Returns the effective plan for a specific YYYY-MM-DD date, honoring any
 * single-day override without mutating the recurring weekly template.
 */
export function getEffectiveDayPlan(
  schedule: WeeklySchedule,
  dateKey: string = toLocalDateKey(new Date())
): ScheduledDay {
  const override = schedule.overrides?.[dateKey];
  if (override) return override;

  const date = parseLocalDateKey(dateKey);
  const dow = date.getDay() as 0 | 1 | 2 | 3 | 4 | 5 | 6;
  const found = schedule.days.find((d) => d.dayOfWeek === dow);
  if (found) return found;

  return {
    dayOfWeek: dow,
    dayType: 'rest',
    routineIds: [],
  };
}

/**
 * Non-blocking smart warning check: returns true when all 7 days of the week
 * are scheduled as workout days with assigned routines and no rest/active recovery.
 */
export function hasSevenConsecutiveWorkoutDays(schedule: WeeklySchedule): boolean {
  if (schedule.days.length < 7) return false;
  return schedule.days.every((d) => d.dayType === 'workout' && d.routineIds.length > 0);
}

/**
 * Cleanly removes a deleted routineId from all recurring schedule days and overrides.
 * If a workout day becomes empty after removal, it transitions safely to 'rest'.
 */
export function removeRoutineFromSchedules(
  schedules: readonly WeeklySchedule[],
  routineId: string
): WeeklySchedule[] {
  const cleanDay = (day: ScheduledDay): ScheduledDay => {
    if (!day.routineIds.includes(routineId)) return day;
    const nextIds = day.routineIds.filter((id) => id !== routineId);
    return {
      ...day,
      routineIds: nextIds,
      dayType: day.dayType === 'workout' && nextIds.length === 0 ? 'rest' : day.dayType,
    };
  };

  return schedules.map((sch) => {
    const nextOverrides: Record<string, ScheduledDay> | undefined = sch.overrides
      ? Object.fromEntries(
          Object.entries(sch.overrides).map(([dk, day]) => [dk, cleanDay(day)])
        )
      : undefined;
    return {
      ...sch,
      days: sch.days.map(cleanDay),
      overrides: nextOverrides,
    };
  });
}

export function swapScheduledDays(
  schedule: WeeklySchedule,
  dayA: 0 | 1 | 2 | 3 | 4 | 5 | 6,
  dayB: 0 | 1 | 2 | 3 | 4 | 5 | 6
): WeeklySchedule {
  if (dayA === dayB) return schedule;
  const planA = schedule.days.find((d) => d.dayOfWeek === dayA);
  const planB = schedule.days.find((d) => d.dayOfWeek === dayB);
  if (!planA || !planB) return schedule;

  return {
    ...schedule,
    days: schedule.days.map((d) => {
      if (d.dayOfWeek === dayA) return { ...planB, dayOfWeek: dayA };
      if (d.dayOfWeek === dayB) return { ...planA, dayOfWeek: dayB };
      return d;
    }),
  };
}

/**
 * Moves a workout from `fromDay` to the next calendar day (merging routine IDs if the
 * next day already has routines), and sets `fromDay` to a Rest Day.
 */
export function moveDayWorkoutToNext(
  schedule: WeeklySchedule,
  fromDay: 0 | 1 | 2 | 3 | 4 | 5 | 6
): WeeklySchedule {
  const nextDay = ((fromDay + 1) % 7) as 0 | 1 | 2 | 3 | 4 | 5 | 6;
  const source = schedule.days.find((d) => d.dayOfWeek === fromDay);
  if (!source || source.routineIds.length === 0) return schedule;

  return {
    ...schedule,
    days: schedule.days.map((d) => {
      if (d.dayOfWeek === fromDay) {
        return {
          dayOfWeek: fromDay,
          dayType: 'rest',
          routineIds: [],
          notes: '',
        };
      }
      if (d.dayOfWeek === nextDay) {
        const mergedIds = [...new Set([...d.routineIds, ...source.routineIds])];
        return {
          ...d,
          dayType: 'workout',
          routineIds: mergedIds,
          reminderTime: d.reminderTime ?? source.reminderTime,
        };
      }
      return d;
    }),
  };
}

export function getDateKeyForWeekDay(
  dayOfWeek: 0 | 1 | 2 | 3 | 4 | 5 | 6,
  weekStartDay: WeekStartDay,
  today: Date = new Date()
): string {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12, 0, 0, 0);
  const diffFromStart = (start.getDay() - weekStartDay + 7) % 7;
  start.setDate(start.getDate() - diffFromStart);
  const targetOffset = (dayOfWeek - weekStartDay + 7) % 7;
  const target = new Date(start);
  target.setDate(start.getDate() + targetOffset);
  return toLocalDateKey(target);
}

/**
 * Converts a WorkoutRoutine into a playable Wod object for Yal's existing WodRunnerView.
 */
export function routineToWod(
  routine: WorkoutRoutine,
  exercisesById: Map<string, Exercise>
): Wod {
  const equipmentSet = new Set<string>();
  const blocks: WodBlock[] = routine.exercises.map((entry) => {
    const ex = exercisesById.get(entry.exerciseId);
    ex?.equipmentRequired.forEach((eq) => equipmentSet.add(eq));

    const setsLabel = entry.sets > 1 ? `${entry.sets}×` : '';
    const repsValue =
      entry.reps && entry.reps > 0 ? `${setsLabel}${entry.reps}` : undefined;
    const noteParts: string[] = [];
    if (entry.weight && entry.weight > 0) noteParts.push(`@${entry.weight}`);
    if (entry.supersetGroupId) noteParts.push(`SS-${entry.supersetGroupId}`);
    if (entry.restSec > 0) noteParts.push(`Rest ${entry.restSec}s`);
    if (entry.notes?.trim()) noteParts.push(entry.notes.trim());
    const joinedNote = noteParts.join(' · ');

    return {
      exerciseId: entry.exerciseId,
      reps: repsValue,
      durationSec: entry.durationSec,
      notes: joinedNote ? { en: joinedNote, fa: joinedNote } : undefined,
    };
  });

  return {
    id: `routine-${routine.id}`,
    title: { en: routine.title, fa: routine.title },
    description: { en: routine.description, fa: routine.description },
    category: 'custom',
    difficulty: routine.difficulty,
    format: 'custom',
    estimatedMinutes: routine.estimatedDurationMin,
    equipmentNeeded: [...equipmentSet] as Wod['equipmentNeeded'],
    blocks,
  };
}
