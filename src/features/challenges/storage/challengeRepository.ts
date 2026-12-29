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
