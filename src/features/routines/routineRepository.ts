import { eventBus } from '../../core/events/eventBus';
import { getStorageAdapter } from '../../core/storage/adapters';
import { removeRoutineFromSchedules } from './routineUtils';
import { createSeedRoutines, createSeedSchedule } from './seedRoutines';
import type { WeekStartDay, WeeklySchedule, WorkoutRoutine } from './types';

export const ROUTINES_STORAGE_KEY = 'yal:routines';
export const SCHEDULES_STORAGE_KEY = 'yal:schedules';

export async function loadRoutines(): Promise<WorkoutRoutine[]> {
  try {
    const adapter = await getStorageAdapter();
    const raw = await adapter.get<unknown>(ROUTINES_STORAGE_KEY);
    if (Array.isArray(raw)) {
      return raw.filter(
        (r): r is WorkoutRoutine =>
          !!r && typeof r === 'object' && typeof (r as WorkoutRoutine).id === 'string'
      );
    }
    // Seed initial PPL routines on first use
    const seeded = createSeedRoutines();
    await adapter.set(ROUTINES_STORAGE_KEY, seeded);
    return seeded;
  } catch {
    return createSeedRoutines();
  }
}

export async function saveRoutines(routines: WorkoutRoutine[]): Promise<WorkoutRoutine[]> {
  const adapter = await getStorageAdapter();
  await adapter.set(ROUTINES_STORAGE_KEY, routines);
  eventBus.emit('routines:updated', { type: 'routine' });
  return routines;
}

export async function upsertRoutine(routine: WorkoutRoutine): Promise<WorkoutRoutine[]> {
  const current = await loadRoutines();
  const now = new Date().toISOString();
  const nextItem: WorkoutRoutine = { ...routine, updatedAt: now };
  const idx = current.findIndex((r) => r.id === routine.id);
  const next =
    idx >= 0 ? current.map((r, i) => (i === idx ? nextItem : r)) : [nextItem, ...current];
  return saveRoutines(next);
}

export async function duplicateRoutine(id: string): Promise<WorkoutRoutine | null> {
  const current = await loadRoutines();
  const src = current.find((r) => r.id === id);
  if (!src) return null;
  const now = new Date().toISOString();
  const copy: WorkoutRoutine = {
    ...src,
    id: `rt-${Date.now()}`,
    title: `${src.title} (Copy)`,
    isDraft: false,
    exercises: src.exercises.map((ex, idx) => ({
      ...ex,
      id: `ex-${Date.now()}-${idx}`,
    })),
    createdAt: now,
    updatedAt: now,
  };
  await saveRoutines([copy, ...current]);
  return copy;
}

/**
 * Deletes a routine and cleanly unschedules it from all weekly schedules/overrides.
 * Returns a snapshot so the caller can provide an instant Undo toast!
 */
export async function deleteRoutineWithCascade(id: string): Promise<{
  deletedRoutine: WorkoutRoutine | null;
  previousSchedules: WeeklySchedule[];
  nextRoutines: WorkoutRoutine[];
  nextSchedules: WeeklySchedule[];
}> {
  const [currentRoutines, currentSchedules] = await Promise.all([
    loadRoutines(),
    loadSchedules(),
  ]);
  const deletedRoutine = currentRoutines.find((r) => r.id === id) ?? null;
  const nextRoutines = currentRoutines.filter((r) => r.id !== id);
  const nextSchedules = removeRoutineFromSchedules(currentSchedules, id);

  const adapter = await getStorageAdapter();
  await adapter.set(ROUTINES_STORAGE_KEY, nextRoutines);
  await adapter.set(SCHEDULES_STORAGE_KEY, nextSchedules);
  eventBus.emit('routines:updated', { type: 'routine' });
  eventBus.emit('routines:updated', { type: 'schedule' });

  return {
    deletedRoutine,
    previousSchedules: currentSchedules,
    nextRoutines,
    nextSchedules,
  };
}

export async function restoreRoutineSnapshot(
  routine: WorkoutRoutine,
  previousSchedules: WeeklySchedule[]
): Promise<void> {
  const currentRoutines = await loadRoutines();
  const exists = currentRoutines.some((r) => r.id === routine.id);
  const nextRoutines = exists ? currentRoutines : [routine, ...currentRoutines];
  const adapter = await getStorageAdapter();
  await adapter.set(ROUTINES_STORAGE_KEY, nextRoutines);
  await adapter.set(SCHEDULES_STORAGE_KEY, previousSchedules);
  eventBus.emit('routines:updated', { type: 'routine' });
  eventBus.emit('routines:updated', { type: 'schedule' });
}

export async function loadSchedules(defaultWeekStart: WeekStartDay = 1): Promise<WeeklySchedule[]> {
  try {
    const adapter = await getStorageAdapter();
    const raw = await adapter.get<unknown>(SCHEDULES_STORAGE_KEY);
    if (Array.isArray(raw) && raw.length > 0) {
      return raw.filter(
        (s): s is WeeklySchedule =>
          !!s &&
          typeof s === 'object' &&
          typeof (s as WeeklySchedule).id === 'string' &&
          Array.isArray((s as WeeklySchedule).days)
      );
    }
    const seeded = [createSeedSchedule(defaultWeekStart)];
    await adapter.set(SCHEDULES_STORAGE_KEY, seeded);
    return seeded;
  } catch {
    return [createSeedSchedule(defaultWeekStart)];
  }
}

export async function saveSchedule(schedule: WeeklySchedule): Promise<WeeklySchedule[]> {
  const current = await loadSchedules(schedule.weekStartDay);
  const idx = current.findIndex((s) => s.id === schedule.id);
  const next =
    idx >= 0 ? current.map((s, i) => (i === idx ? schedule : s)) : [schedule, ...current];
  const adapter = await getStorageAdapter();
  await adapter.set(SCHEDULES_STORAGE_KEY, next);
  eventBus.emit('routines:updated', { type: 'schedule' });
  return next;
}
