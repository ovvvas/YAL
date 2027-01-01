import { eventBus } from '../../../core/events/eventBus';
import { getStorageAdapter } from '../../../core/storage/adapters';
import type {
  ChallengeLogEntry,
  DeckOfPainConfig,
  DeckOfPainDifficulty,
  GtgDailySession,
  JokerCardConfig,
} from '../types';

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

export const DECK_OF_PAIN_CONFIG_STORAGE_KEY = 'yal:challenges:deck-of-pain-config';

function normalizeJokerConfig(raw: unknown, fallback: JokerCardConfig): JokerCardConfig {
  if (!raw || typeof raw !== 'object') return fallback;
  const candidate = raw as Partial<JokerCardConfig>;
  const exerciseId =
    typeof candidate.exerciseId === 'string' && candidate.exerciseId.trim()
      ? candidate.exerciseId
      : fallback.exerciseId;
  const value =
    typeof candidate.value === 'number' && Number.isFinite(candidate.value) && candidate.value >= 1
      ? Math.min(500, Math.round(candidate.value))
      : fallback.value;
  const unit = candidate.unit === 'seconds' ? 'seconds' : 'reps';
  return { exerciseId, value, unit };
}

export function normalizeDeckOfPainConfig(
  raw: unknown,
  fallback: DeckOfPainConfig
): DeckOfPainConfig {
  if (!raw || typeof raw !== 'object') return fallback;
  const c = raw as Partial<DeckOfPainConfig>;
  const defaultJokers: [JokerCardConfig, JokerCardConfig] = fallback.jokers ?? [
    { exerciseId: fallback.jokerExerciseId, value: fallback.jokerReps, unit: 'reps' },
    { exerciseId: fallback.jokerExerciseId, value: fallback.jokerReps, unit: 'reps' },
  ];
  const fallbackLegacyEx =
    typeof c.jokerExerciseId === 'string' && c.jokerExerciseId.trim()
      ? c.jokerExerciseId
      : fallback.jokerExerciseId;
  const fallbackLegacyReps =
    typeof c.jokerReps === 'number' && Number.isFinite(c.jokerReps) && c.jokerReps >= 1
      ? Math.min(500, Math.round(c.jokerReps))
      : fallback.jokerReps;

  const rawJokers = Array.isArray(c.jokers) ? c.jokers : [];
  const joker1 = normalizeJokerConfig(rawJokers[0], {
    ...defaultJokers[0],
    exerciseId: fallbackLegacyEx || defaultJokers[0].exerciseId,
    value: fallbackLegacyReps || defaultJokers[0].value,
  });
  const joker2 = normalizeJokerConfig(rawJokers[1], {
    ...defaultJokers[1],
    exerciseId: fallbackLegacyEx || defaultJokers[1].exerciseId,
    value: fallbackLegacyReps || defaultJokers[1].value,
  });

  const rawSuitUnits = c.suitUnits;
  const suitUnits =
    rawSuitUnits && typeof rawSuitUnits === 'object'
      ? {
          diamonds: rawSuitUnits.diamonds === 'seconds' ? ('seconds' as const) : ('reps' as const),
          spades: rawSuitUnits.spades === 'seconds' ? ('seconds' as const) : ('reps' as const),
          hearts: rawSuitUnits.hearts === 'seconds' ? ('seconds' as const) : ('reps' as const),
          clubs: rawSuitUnits.clubs === 'seconds' ? ('seconds' as const) : ('reps' as const),
        }
      : fallback.suitUnits;

  const isValidDifficulty = (val: unknown): val is DeckOfPainDifficulty =>
    val === 'beginner' || val === 'standard' || val === 'advanced' || val === 'pahlavan';
  const difficulty: DeckOfPainDifficulty = isValidDifficulty(c.difficulty)
    ? c.difficulty
    : isValidDifficulty(fallback.difficulty)
      ? fallback.difficulty
      : 'standard';

  return {
    difficulty,
    suitExercises: {
      diamonds:
        typeof c.suitExercises?.diamonds === 'string' && c.suitExercises.diamonds
          ? c.suitExercises.diamonds
          : fallback.suitExercises.diamonds,
      spades:
        typeof c.suitExercises?.spades === 'string' && c.suitExercises.spades
          ? c.suitExercises.spades
          : fallback.suitExercises.spades,
      hearts:
        typeof c.suitExercises?.hearts === 'string' && c.suitExercises.hearts
          ? c.suitExercises.hearts
          : fallback.suitExercises.hearts,
      clubs:
        typeof c.suitExercises?.clubs === 'string' && c.suitExercises.clubs
          ? c.suitExercises.clubs
          : fallback.suitExercises.clubs,
    },
    ...(suitUnits ? { suitUnits } : {}),
    includeJokers: Boolean(c.includeJokers),
    jokerExerciseId: joker1.exerciseId,
    jokerReps: joker1.value,
    jokers: [joker1, joker2],
  };
}

export async function loadDeckOfPainConfig(
  fallback: DeckOfPainConfig
): Promise<DeckOfPainConfig> {
  try {
    const adapter = await getStorageAdapter();
    const raw = await adapter.get<unknown>(DECK_OF_PAIN_CONFIG_STORAGE_KEY);
    if (raw) {
      return normalizeDeckOfPainConfig(raw, fallback);
    }
  } catch {
    // fallback to defaults
  }
  return fallback;
}

export async function saveDeckOfPainConfig(config: DeckOfPainConfig): Promise<DeckOfPainConfig> {
  const normalized = normalizeDeckOfPainConfig(config, config);
  const adapter = await getStorageAdapter();
  await adapter.set(DECK_OF_PAIN_CONFIG_STORAGE_KEY, normalized);
  return normalized;
}

