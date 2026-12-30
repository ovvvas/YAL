import { eventBus } from '../../../core/events/eventBus';
import { getStorageAdapter } from '../../../core/storage/adapters';
import type { ChallengeLogEntry, GtgDailySession } from '../types';

export const CHALLENGE_LOGS_STORAGE_KEY = 'yal:challenges:logs';
export const GTG_DAILY_STORAGE_KEY = 'yal:challenges:gtg-daily';

export function getTodayDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createDefaultGtgSession(dateKey = getTodayDateKey()): GtgDailySession {
  return {
    dateKey,
    reminderIntervalMin: 60,
    targets: [
      {
        exerciseId: 'bw-push-up',
        targetSets: 20,
        repsPerSet: 10,
        completedSets: 0,
        lastLoggedAt: null,
      },
      {
        exerciseId: 'pb-strict-pull-up',
        targetSets: 20,
        repsPerSet: 5,
        completedSets: 0,
        lastLoggedAt: null,
      },
    ],
    updatedAt: new Date().toISOString(),
  };
}

export async function loadGtgDailySession(): Promise<GtgDailySession> {
  const today = getTodayDateKey();
  try {
    const adapter = await getStorageAdapter();
    const raw = await adapter.get<unknown>(GTG_DAILY_STORAGE_KEY);
    if (
      raw &&
      typeof raw === 'object' &&
      (raw as GtgDailySession).dateKey === today &&
      Array.isArray((raw as GtgDailySession).targets)
    ) {
      return raw as GtgDailySession;
    }
  } catch {
    // Fallback to fresh session for today
  }
  return createDefaultGtgSession(today);
}

export async function saveGtgDailySession(session: GtgDailySession): Promise<GtgDailySession> {
  const next: GtgDailySession = {
    ...session,
    updatedAt: new Date().toISOString(),
  };
  const adapter = await getStorageAdapter();
  await adapter.set(GTG_DAILY_STORAGE_KEY, next);
  return next;
}

export async function loadChallengeLogs(): Promise<ChallengeLogEntry[]> {
  try {
    const adapter = await getStorageAdapter();
    const raw = await adapter.get<unknown>(CHALLENGE_LOGS_STORAGE_KEY);
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (item): item is ChallengeLogEntry =>
        !!item && typeof item === 'object' && typeof (item as ChallengeLogEntry).id === 'string'
    );
  } catch {
    return [];
  }
}

export async function appendChallengeLog(entry: ChallengeLogEntry): Promise<ChallengeLogEntry[]> {
  const current = await loadChallengeLogs();
  const next = [entry, ...current].slice(0, 200);
  const adapter = await getStorageAdapter();
  await adapter.set(CHALLENGE_LOGS_STORAGE_KEY, next);
  eventBus.emit('challenge:completed', entry);
  return next;
}

export const IRANIAN_30D_STORAGE_KEY = 'yal:challenges:iranian-pushup-30d';

export interface StoredIranian30dProgress {
  level: 'beginner' | 'intermediate' | 'advanced';
  completedDays: number[];
  selectedDay: number;
  updatedAt: string;
}

export function createDefaultIranian30dProgress(): StoredIranian30dProgress {
  return {
    level: 'intermediate',
    completedDays: [],
    selectedDay: 1,
    updatedAt: new Date().toISOString(),
  };
}

export async function loadIranian30dProgress(): Promise<StoredIranian30dProgress> {
  try {
    const adapter = await getStorageAdapter();
    const raw = await adapter.get<unknown>(IRANIAN_30D_STORAGE_KEY);
    if (raw && typeof raw === 'object') {
      const candidate = raw as Partial<StoredIranian30dProgress>;
      const level =
        candidate.level === 'beginner' ||
        candidate.level === 'intermediate' ||
        candidate.level === 'advanced'
          ? candidate.level
          : 'intermediate';
      const completedDays = Array.isArray(candidate.completedDays)
        ? Array.from(
            new Set(
              candidate.completedDays
                .map((d) => Number(d))
                .filter((d) => Number.isInteger(d) && d >= 1 && d <= 30)
            )
          ).sort((a, b) => a - b)
        : [];
      const selectedDay =
        typeof candidate.selectedDay === 'number' &&
        candidate.selectedDay >= 1 &&
        candidate.selectedDay <= 30
          ? Math.round(candidate.selectedDay)
          : 1;
      return {
        level,
        completedDays,
        selectedDay,
        updatedAt:
          typeof candidate.updatedAt === 'string'
            ? candidate.updatedAt
            : new Date().toISOString(),
      };
    }
  } catch {
    // Fallback to clean default progress
  }
  return createDefaultIranian30dProgress();
}

export async function saveIranian30dProgress(
  progress: Omit<StoredIranian30dProgress, 'updatedAt'>
): Promise<StoredIranian30dProgress> {
  const next: StoredIranian30dProgress = {
    level: progress.level,
    completedDays: Array.from(
      new Set(progress.completedDays.filter((d) => Number.isInteger(d) && d >= 1 && d <= 30))
    ).sort((a, b) => a - b),
    selectedDay: Math.min(30, Math.max(1, Math.round(progress.selectedDay))),
    updatedAt: new Date().toISOString(),
  };
  const adapter = await getStorageAdapter();
  await adapter.set(IRANIAN_30D_STORAGE_KEY, next);
  return next;
}

export async function resetIranian30dProgress(
  level: StoredIranian30dProgress['level'] = 'intermediate'
): Promise<StoredIranian30dProgress> {
  return saveIranian30dProgress({ level, completedDays: [], selectedDay: 1 });
}
