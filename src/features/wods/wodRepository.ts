import { eventBus } from '../../core/events/eventBus';
import { getStorageAdapter } from '../../core/storage/adapters';
import type { WorkoutLogEntry } from './types';

export const WOD_FAVORITES_STORAGE_KEY = 'yal:wods:favorites';
export const WORKOUT_LOGS_STORAGE_KEY = 'yal:workouts:logs';

export async function loadFavoriteWodIds(): Promise<string[]> {
  try {
    const adapter = await getStorageAdapter();
    const raw = await adapter.get<unknown>(WOD_FAVORITES_STORAGE_KEY);
    if (!Array.isArray(raw)) return [];
    return raw.filter((item): item is string => typeof item === 'string');
  } catch {
    return [];
  }
}

export async function toggleFavoriteWodId(wodId: string): Promise<string[]> {
  const current = await loadFavoriteWodIds();
  const next = current.includes(wodId)
    ? current.filter((id) => id !== wodId)
    : [wodId, ...current];
  const adapter = await getStorageAdapter();
  await adapter.set(WOD_FAVORITES_STORAGE_KEY, next);
  return next;
}

export async function loadWorkoutLogs(): Promise<WorkoutLogEntry[]> {
  try {
    const adapter = await getStorageAdapter();
    const raw = await adapter.get<unknown>(WORKOUT_LOGS_STORAGE_KEY);
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (item): item is WorkoutLogEntry =>
        !!item && typeof item === 'object' && typeof (item as WorkoutLogEntry).id === 'string'
    );
  } catch {
    return [];
  }
}

export async function appendWorkoutLog(entry: WorkoutLogEntry): Promise<WorkoutLogEntry[]> {
  const current = await loadWorkoutLogs();
  const next = [entry, ...current].slice(0, 200);
  const adapter = await getStorageAdapter();
  await adapter.set(WORKOUT_LOGS_STORAGE_KEY, next);
  eventBus.emit('workout:logged', entry);
  return next;
}
