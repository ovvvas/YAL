import { eventBus } from '../../core/events/eventBus';
import { getStorageAdapter } from '../../core/storage/adapters';
import type { TimerLogEntry, UserProfile, WeightEntry } from './types';

export const USER_PROFILE_STORAGE_KEY = 'yal:profile';
export const WEIGHT_LOGS_STORAGE_KEY = 'yal:profile:weights';
export const TIMER_LOGS_STORAGE_KEY = 'yal:timer:logs';

export function createDefaultProfile(): UserProfile {
  return {
    displayName: '',
    heightCm: null,
    currentWeightKg: null,
    targetWeightKg: null,
    age: null,
    gender: 'prefer-not-to-say',
    fitnessGoal: '',
    weeklyGoalMode: 'minutes',
    weeklyGoalMinutes: 150,
    weeklyGoalDays: 4,
    updatedAt: new Date().toISOString(),
  };
}

export async function loadUserProfile(): Promise<UserProfile> {
  try {
    const adapter = await getStorageAdapter();
    const raw = await adapter.get<unknown>(USER_PROFILE_STORAGE_KEY);
    if (raw && typeof raw === 'object') {
      return { ...createDefaultProfile(), ...(raw as Partial<UserProfile>) };
    }
  } catch {
    // fallback to defaults
  }
  return createDefaultProfile();
}

export async function saveUserProfile(profile: UserProfile): Promise<UserProfile> {
  const next: UserProfile = {
    ...profile,
    updatedAt: new Date().toISOString(),
  };
  const adapter = await getStorageAdapter();
  await adapter.set(USER_PROFILE_STORAGE_KEY, next);
  eventBus.emit('profile:updated', { type: 'profile' });
  return next;
}

export async function loadWeightEntries(): Promise<WeightEntry[]> {
  try {
    const adapter = await getStorageAdapter();
    const raw = await adapter.get<unknown>(WEIGHT_LOGS_STORAGE_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
      .filter(
        (item): item is WeightEntry =>
          !!item &&
          typeof item === 'object' &&
          typeof (item as WeightEntry).id === 'string' &&
          typeof (item as WeightEntry).weightKg === 'number' &&
          typeof (item as WeightEntry).dateKey === 'string'
      )
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.createdAt.localeCompare(b.createdAt));
  } catch {
    return [];
  }
}

export async function upsertWeightEntry(entry: WeightEntry): Promise<WeightEntry[]> {
  const current = await loadWeightEntries();
  const idx = current.findIndex((item) => item.id === entry.id);
  const next = (
    idx >= 0 ? current.map((item, i) => (i === idx ? entry : item)) : [...current, entry]
  ).sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.createdAt.localeCompare(b.createdAt));

  const adapter = await getStorageAdapter();
  await adapter.set(WEIGHT_LOGS_STORAGE_KEY, next);

  // Sync profile currentWeightKg to latest chronological weight log
  const latest = next[next.length - 1];
  if (latest) {
    const profile = await loadUserProfile();
    if (profile.currentWeightKg !== latest.weightKg) {
      await adapter.set(USER_PROFILE_STORAGE_KEY, {
        ...profile,
        currentWeightKg: latest.weightKg,
        updatedAt: new Date().toISOString(),
      });
    }
  }

  eventBus.emit('profile:updated', { type: 'weights' });
  return next;
}

export async function deleteWeightEntry(id: string): Promise<WeightEntry[]> {
  const current = await loadWeightEntries();
  const next = current.filter((item) => item.id !== id);
  const adapter = await getStorageAdapter();
  await adapter.set(WEIGHT_LOGS_STORAGE_KEY, next);

  const latest = next[next.length - 1];
  const profile = await loadUserProfile();
  await adapter.set(USER_PROFILE_STORAGE_KEY, {
    ...profile,
    currentWeightKg: latest ? latest.weightKg : profile.currentWeightKg,
    updatedAt: new Date().toISOString(),
  });

  eventBus.emit('profile:updated', { type: 'weights' });
  return next;
}

export async function loadTimerLogs(): Promise<TimerLogEntry[]> {
  try {
    const adapter = await getStorageAdapter();
    const raw = await adapter.get<unknown>(TIMER_LOGS_STORAGE_KEY);
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (item): item is TimerLogEntry =>
        !!item && typeof item === 'object' && typeof (item as TimerLogEntry).id === 'string'
    );
  } catch {
    return [];
  }
}

export async function appendTimerLog(entry: TimerLogEntry): Promise<TimerLogEntry[]> {
  const current = await loadTimerLogs();
  const next = [entry, ...current].slice(0, 200);
  const adapter = await getStorageAdapter();
  await adapter.set(TIMER_LOGS_STORAGE_KEY, next);
  eventBus.emit('timer:logged', entry);
  return next;
}
