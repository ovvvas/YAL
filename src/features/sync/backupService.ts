import { eventBus } from '../../core/events/eventBus';
import { getStorageAdapter } from '../../core/storage/adapters';
import { migrateAndNormalizeSettings, saveSettings } from '../../core/storage/settingsRepository';
import { SETTINGS_STORAGE_KEY, type AppSettings } from '../../core/types';
import {
  CHALLENGE_LOGS_STORAGE_KEY,
  DECK_OF_PAIN_CONFIG_STORAGE_KEY,
  GTG_DAILY_STORAGE_KEY,
  IRANIAN_30D_STORAGE_KEY,
  type StoredIranian30dProgress,
} from '../challenges/storage/challengeRepository';
import type { ChallengeLogEntry, DeckOfPainConfig, GtgDailySession } from '../challenges/types';
import { EQUIPMENT_STORAGE_KEY } from '../equipment/equipmentRepository';
import type { EquipmentProfile } from '../equipment/types';
import { CUSTOM_EXERCISES_STORAGE_KEY } from '../exercises/exerciseService';
import type { Exercise } from '../exercises/types';
import {
  normalizeUserProfile,
  STRENGTH_LOGS_STORAGE_KEY,
  TIMER_LOGS_STORAGE_KEY,
  TYPED_GOALS_STORAGE_KEY,
  USER_PROFILE_STORAGE_KEY,
  WEIGHT_LOGS_STORAGE_KEY,
} from '../profile/profileRepository';
import type {
  StrengthLogEntry,
  TimerLogEntry,
  TypedGoal,
  UserProfile,
  WeightEntry,
} from '../profile/types';
import { ROUTINES_STORAGE_KEY, SCHEDULES_STORAGE_KEY } from '../routines/routineRepository';
import type { WeeklySchedule, WorkoutRoutine } from '../routines/types';
import type { CustomTimerPreset } from '../timer/engine/types';
import { CUSTOM_TIMER_PRESETS_KEY } from '../timer/storage/customPresetsRepository';
import { WOD_FAVORITES_STORAGE_KEY, WORKOUT_LOGS_STORAGE_KEY } from '../wods/wodRepository';
import type { Wod, WorkoutLogEntry } from '../wods/types';
import {
  BACKUP_SCHEMA_VERSION,
  ROLLBACK_SNAPSHOT_KEY,
  type BackupCounts,
  type BackupValidationResult,
  type RestoreMode,
  type StorageBreakdown,
  type YalBackupData,
  type YalBackupFile,
} from './types';

function emptyBackupData(): YalBackupData {
  return {
    settings: null,
    timerPresets: [],
    equipment: null,
    customExercises: [],
    favoriteWods: [],
    customWods: [],
    challengeHistory: [],
    activeGrooveSessions: [],
    iranian30dProgress: null,
    deckOfPainConfig: null,
    profile: null,
    weightLogs: [],
    typedGoals: [],
    strengthLogs: [],
    workoutHistory: [],
    timerLogs: [],
    routines: [],
    schedules: [],
  };
}

export function countBackupRecords(data: YalBackupData): BackupCounts {
  return {
    settings: data.settings ? 1 : 0,
    timerPresets: data.timerPresets.length,
    customExercises: data.customExercises.length,
    favoriteWods: data.favoriteWods.length,
    customWods: data.customWods.length,
    challengeHistory: data.challengeHistory.length,
    activeGrooveSessions: data.activeGrooveSessions.length,
    iranian30dProgress: data.iranian30dProgress ? data.iranian30dProgress.completedDays.length : 0,
    weightLogs: data.weightLogs.length,
    typedGoals: data.typedGoals.length,
    strengthLogs: data.strengthLogs.length,
    workoutHistory: data.workoutHistory.length,
    timerLogs: data.timerLogs.length,
    routines: data.routines.length,
    schedules: data.schedules.length,
  };
}

function byteSize(value: unknown): number {
  if (value === null || value === undefined) return 0;
  const json = JSON.stringify(value);
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(json).length;
  }
  return json.length * 2;
}

/**
 * Deterministic SHA-256 hex digest using Web Crypto API (with graceful fallback).
 */
export async function computeSha256(text: string): Promise<string> {
  if (
    typeof crypto !== 'undefined' &&
    crypto.subtle &&
    typeof crypto.subtle.digest === 'function' &&
    typeof TextEncoder !== 'undefined'
  ) {
    const encoded = new TextEncoder().encode(text);
    const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Simple non-crypto fallback fingerprint for constrained environments
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv-${(h >>> 0).toString(16).padStart(8, '0')}`;
}

function asArray<T>(val: unknown): T[] {
  return Array.isArray(val) ? (val as T[]) : [];
}

function normalizeIranian30d(raw: unknown): StoredIranian30dProgress | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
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
      typeof candidate.updatedAt === 'string' ? candidate.updatedAt : new Date().toISOString(),
  };
}

function getRecordTimestamp(item: unknown): number {
  if (!item || typeof item !== 'object') return 0;
  const rec = item as Record<string, unknown>;
  const raw =
    rec.deletedAt ?? rec.updatedAt ?? rec.endedAt ?? rec.createdAt ?? rec.startedAt ?? '';
  if (typeof raw !== 'string') return 0;
  const parsed = Date.parse(raw);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Merges two arrays of records keyed by `id`, picking the newer record when timestamps conflict.
 */
export function mergeRecordsById<T extends { id: string }>(
  existing: readonly T[],
  incoming: readonly T[]
): T[] {
  const map = new Map<string, T>();
  for (const item of existing) {
    if (item && typeof item.id === 'string') map.set(item.id, item);
  }
  for (const item of incoming) {
    if (!item || typeof item.id !== 'string') continue;
    const prev = map.get(item.id);
    if (!prev) {
      map.set(item.id, item);
    } else if (getRecordTimestamp(item) >= getRecordTimestamp(prev)) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
}

/**
 * Validates and migrates a raw JSON string from:
 * - schemaVersion 1 (flat StorageExportEnvelope.entries)
 * - schemaVersion 2 (structured YalBackupFile without goals/strength/routines/schedules/iranian30d)
 * - schemaVersion 3 (complete offline-first backup including analytical & routine stores)
 * Always normalizes legacy profile.gender values strictly to 'female' | 'male'.
 */
export async function validateAndMigrateBackup(rawJson: string): Promise<BackupValidationResult> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, errorCode: 'INVALID_JSON' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, errorCode: 'CORRUPT_PAYLOAD' };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.app !== 'YAL') {
    return { ok: false, errorCode: 'INVALID_APP' };
  }

  const version = obj.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { ok: false, errorCode: 'UNSUPPORTED_SCHEMA' };
  }
  if (version > BACKUP_SCHEMA_VERSION) {
    return { ok: false, errorCode: 'UNSUPPORTED_SCHEMA' };
  }

  const exportedAt =
    typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString();

  // Schema v1 -> v3 migration (flat StorageExportEnvelope.entries)
  if (version === 1) {
    if (!obj.entries || typeof obj.entries !== 'object' || Array.isArray(obj.entries)) {
      return { ok: false, errorCode: 'CORRUPT_PAYLOAD' };
    }
    const entries = obj.entries as Record<string, unknown>;
    const rawSettings = entries[SETTINGS_STORAGE_KEY];
    const gtgRaw = entries[GTG_DAILY_STORAGE_KEY];
    const rawProfile = entries[USER_PROFILE_STORAGE_KEY];

    const data: YalBackupData = {
      settings: rawSettings ? migrateAndNormalizeSettings(rawSettings) : null,
      timerPresets: asArray<CustomTimerPreset>(entries[CUSTOM_TIMER_PRESETS_KEY]),
      equipment:
        entries[EQUIPMENT_STORAGE_KEY] && typeof entries[EQUIPMENT_STORAGE_KEY] === 'object'
          ? (entries[EQUIPMENT_STORAGE_KEY] as EquipmentProfile)
          : null,
      customExercises: asArray<Exercise>(entries[CUSTOM_EXERCISES_STORAGE_KEY]),
      favoriteWods: asArray<string>(entries[WOD_FAVORITES_STORAGE_KEY]).filter(
        (x) => typeof x === 'string'
      ),
      customWods: [],
      challengeHistory: asArray<ChallengeLogEntry>(entries[CHALLENGE_LOGS_STORAGE_KEY]),
      activeGrooveSessions:
        gtgRaw && typeof gtgRaw === 'object' ? [gtgRaw as GtgDailySession] : [],
      iranian30dProgress: normalizeIranian30d(entries[IRANIAN_30D_STORAGE_KEY]),
      deckOfPainConfig:
        entries[DECK_OF_PAIN_CONFIG_STORAGE_KEY] &&
        typeof entries[DECK_OF_PAIN_CONFIG_STORAGE_KEY] === 'object'
          ? (entries[DECK_OF_PAIN_CONFIG_STORAGE_KEY] as DeckOfPainConfig)
          : null,
      profile:
        rawProfile && typeof rawProfile === 'object' && !Array.isArray(rawProfile)
          ? normalizeUserProfile(rawProfile as Partial<UserProfile>)
          : null,
      weightLogs: asArray<WeightEntry>(entries[WEIGHT_LOGS_STORAGE_KEY]),
      typedGoals: asArray<TypedGoal>(entries[TYPED_GOALS_STORAGE_KEY]),
      strengthLogs: asArray<StrengthLogEntry>(entries[STRENGTH_LOGS_STORAGE_KEY]),
      workoutHistory: asArray<WorkoutLogEntry>(entries[WORKOUT_LOGS_STORAGE_KEY]),
      timerLogs: asArray<TimerLogEntry>(entries[TIMER_LOGS_STORAGE_KEY]),
      routines: asArray<WorkoutRoutine>(entries[ROUTINES_STORAGE_KEY]),
      schedules: asArray<WeeklySchedule>(entries[SCHEDULES_STORAGE_KEY]),
    };

    const counts = countBackupRecords(data);
    return {
      ok: true,
      backup: {
        app: 'YAL',
        schemaVersion: BACKUP_SCHEMA_VERSION,
        exportedAt,
        data,
      },
      sourceSchemaVersion: 1,
      migrated: true,
      counts,
    };
  }

  // Schema v2 -> v3 migration & v3 validation
  if (!obj.data || typeof obj.data !== 'object' || Array.isArray(obj.data)) {
    return { ok: false, errorCode: 'CORRUPT_PAYLOAD' };
  }

  const rawData = obj.data as Record<string, unknown>;

  // Optional SHA-256 integrity verification against raw source payload before migration
  if (obj.integrity && typeof obj.integrity === 'object') {
    const expectedHash = (obj.integrity as Record<string, unknown>).sha256;
    if (typeof expectedHash === 'string' && expectedHash.length > 0) {
      const actualHash = await computeSha256(JSON.stringify(rawData));
      if (actualHash !== expectedHash) {
        return { ok: false, errorCode: 'CHECKSUM_MISMATCH' };
      }
    }
  }

  const data: YalBackupData = {
    settings:
      rawData.settings && typeof rawData.settings === 'object'
        ? migrateAndNormalizeSettings(rawData.settings)
        : null,
    timerPresets: asArray<CustomTimerPreset>(rawData.timerPresets),
    equipment:
      rawData.equipment && typeof rawData.equipment === 'object'
        ? (rawData.equipment as EquipmentProfile)
        : null,
    customExercises: asArray<Exercise>(rawData.customExercises),
    favoriteWods: asArray<string>(rawData.favoriteWods).filter((x) => typeof x === 'string'),
    customWods: asArray<Wod>(rawData.customWods),
    challengeHistory: asArray<ChallengeLogEntry>(rawData.challengeHistory),
    activeGrooveSessions: asArray<GtgDailySession>(rawData.activeGrooveSessions),
    iranian30dProgress: normalizeIranian30d(rawData.iranian30dProgress),
    deckOfPainConfig:
      rawData.deckOfPainConfig &&
      typeof rawData.deckOfPainConfig === 'object' &&
      !Array.isArray(rawData.deckOfPainConfig)
        ? (rawData.deckOfPainConfig as DeckOfPainConfig)
        : null,
    profile:
      rawData.profile && typeof rawData.profile === 'object' && !Array.isArray(rawData.profile)
        ? normalizeUserProfile(rawData.profile as Partial<UserProfile>)
        : null,
    weightLogs: asArray<WeightEntry>(rawData.weightLogs),
    typedGoals: asArray<TypedGoal>(rawData.typedGoals),
    strengthLogs: asArray<StrengthLogEntry>(rawData.strengthLogs),
    workoutHistory: asArray<WorkoutLogEntry>(rawData.workoutHistory),
    timerLogs: asArray<TimerLogEntry>(rawData.timerLogs),
    routines: asArray<WorkoutRoutine>(rawData.routines),
    schedules: asArray<WeeklySchedule>(rawData.schedules),
  };

  const counts = countBackupRecords(data);
  return {
    ok: true,
    backup: {
      app: 'YAL',
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt,
      data,
    },
    sourceSchemaVersion: version,
    migrated: version < BACKUP_SCHEMA_VERSION,
    counts,
  };
}

export async function buildPortableBackup(): Promise<YalBackupFile> {
  const adapter = await getStorageAdapter();
  const [
    settings,
    timerPresets,
    equipment,
    customExercises,
    favoriteWods,
    challengeHistory,
    gtgDaily,
    iranian30d,
    deckOfPainConfig,
    profile,
    weightLogs,
    typedGoals,
    strengthLogs,
    workoutHistory,
    timerLogs,
    routines,
    schedules,
  ] = await Promise.all([
    adapter.get<AppSettings>(SETTINGS_STORAGE_KEY),
    adapter.get<CustomTimerPreset[]>(CUSTOM_TIMER_PRESETS_KEY),
    adapter.get<EquipmentProfile>(EQUIPMENT_STORAGE_KEY),
    adapter.get<Exercise[]>(CUSTOM_EXERCISES_STORAGE_KEY),
    adapter.get<string[]>(WOD_FAVORITES_STORAGE_KEY),
    adapter.get<ChallengeLogEntry[]>(CHALLENGE_LOGS_STORAGE_KEY),
    adapter.get<GtgDailySession>(GTG_DAILY_STORAGE_KEY),
    adapter.get<StoredIranian30dProgress>(IRANIAN_30D_STORAGE_KEY),
    adapter.get<DeckOfPainConfig>(DECK_OF_PAIN_CONFIG_STORAGE_KEY),
    adapter.get<UserProfile>(USER_PROFILE_STORAGE_KEY),
    adapter.get<WeightEntry[]>(WEIGHT_LOGS_STORAGE_KEY),
    adapter.get<TypedGoal[]>(TYPED_GOALS_STORAGE_KEY),
    adapter.get<StrengthLogEntry[]>(STRENGTH_LOGS_STORAGE_KEY),
    adapter.get<WorkoutLogEntry[]>(WORKOUT_LOGS_STORAGE_KEY),
    adapter.get<TimerLogEntry[]>(TIMER_LOGS_STORAGE_KEY),
    adapter.get<WorkoutRoutine[]>(ROUTINES_STORAGE_KEY),
    adapter.get<WeeklySchedule[]>(SCHEDULES_STORAGE_KEY),
  ]);

  const data: YalBackupData = {
    ...emptyBackupData(),
    settings: settings ?? null,
    timerPresets: asArray<CustomTimerPreset>(timerPresets),
    equipment: equipment ?? null,
    customExercises: asArray<Exercise>(customExercises),
    favoriteWods: asArray<string>(favoriteWods),
    customWods: [],
    challengeHistory: asArray<ChallengeLogEntry>(challengeHistory),
    activeGrooveSessions: gtgDaily ? [gtgDaily] : [],
    iranian30dProgress: normalizeIranian30d(iranian30d),
    deckOfPainConfig: deckOfPainConfig ?? null,
    profile: profile ? normalizeUserProfile(profile) : null,
    weightLogs: asArray<WeightEntry>(weightLogs),
    typedGoals: asArray<TypedGoal>(typedGoals),
    strengthLogs: asArray<StrengthLogEntry>(strengthLogs),
    workoutHistory: asArray<WorkoutLogEntry>(workoutHistory),
    timerLogs: asArray<TimerLogEntry>(timerLogs),
    routines: asArray<WorkoutRoutine>(routines),
    schedules: asArray<WeeklySchedule>(schedules),
  };

  const sha256 = await computeSha256(JSON.stringify(data));
  return {
    app: 'YAL',
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    integrity: {
      counts: countBackupRecords(data),
      sha256,
    },
    data,
  };
}

export async function restorePortableBackup(
  backup: YalBackupFile,
  mode: RestoreMode
): Promise<{ importedRecords: number; rollbackSaved: boolean }> {
  const adapter = await getStorageAdapter();
  let rollbackSaved = false;

  if (mode === 'replace') {
    const snapshot = await buildPortableBackup();
    await adapter.set(ROLLBACK_SNAPSHOT_KEY, snapshot);
    rollbackSaved = true;

    const { data } = backup;
    if (data.settings) {
      const normalized = await saveSettings(migrateAndNormalizeSettings(data.settings));
      eventBus.emit('settings:updated', normalized);
    }
    await adapter.set(CUSTOM_TIMER_PRESETS_KEY, data.timerPresets);
    if (data.equipment) await adapter.set(EQUIPMENT_STORAGE_KEY, data.equipment);
    await adapter.set(CUSTOM_EXERCISES_STORAGE_KEY, data.customExercises);
    await adapter.set(WOD_FAVORITES_STORAGE_KEY, data.favoriteWods);
    await adapter.set(CHALLENGE_LOGS_STORAGE_KEY, data.challengeHistory);
    if (data.activeGrooveSessions[0]) {
      await adapter.set(GTG_DAILY_STORAGE_KEY, data.activeGrooveSessions[0]);
    } else {
      await adapter.remove(GTG_DAILY_STORAGE_KEY);
    }
    if (data.iranian30dProgress) {
      await adapter.set(IRANIAN_30D_STORAGE_KEY, normalizeIranian30d(data.iranian30dProgress));
    } else {
      await adapter.remove(IRANIAN_30D_STORAGE_KEY);
    }
    if (data.deckOfPainConfig) {
      await adapter.set(DECK_OF_PAIN_CONFIG_STORAGE_KEY, data.deckOfPainConfig);
    } else {
      await adapter.remove(DECK_OF_PAIN_CONFIG_STORAGE_KEY);
    }
    if (data.profile) {
      await adapter.set(USER_PROFILE_STORAGE_KEY, normalizeUserProfile(data.profile));
    }
    await adapter.set(WEIGHT_LOGS_STORAGE_KEY, data.weightLogs);
    await adapter.set(TYPED_GOALS_STORAGE_KEY, data.typedGoals);
    await adapter.set(STRENGTH_LOGS_STORAGE_KEY, data.strengthLogs);
    await adapter.set(WORKOUT_LOGS_STORAGE_KEY, data.workoutHistory);
    await adapter.set(TIMER_LOGS_STORAGE_KEY, data.timerLogs);
    await adapter.set(ROUTINES_STORAGE_KEY, data.routines);
    await adapter.set(SCHEDULES_STORAGE_KEY, data.schedules);
  } else {
    // Merge mode: keep existing records and merge missing/newer items by ID
    const [
      curPresets,
      curExercises,
      curFavs,
      curChallenges,
      curGtg,
      curIranian30d,
      curWeights,
      curGoals,
      curStrengthLogs,
      curWorkouts,
      curTimers,
      curRoutines,
      curSchedules,
    ] = await Promise.all([
      adapter.get<CustomTimerPreset[]>(CUSTOM_TIMER_PRESETS_KEY),
      adapter.get<Exercise[]>(CUSTOM_EXERCISES_STORAGE_KEY),
      adapter.get<string[]>(WOD_FAVORITES_STORAGE_KEY),
      adapter.get<ChallengeLogEntry[]>(CHALLENGE_LOGS_STORAGE_KEY),
      adapter.get<GtgDailySession>(GTG_DAILY_STORAGE_KEY),
      adapter.get<StoredIranian30dProgress>(IRANIAN_30D_STORAGE_KEY),
      adapter.get<WeightEntry[]>(WEIGHT_LOGS_STORAGE_KEY),
      adapter.get<TypedGoal[]>(TYPED_GOALS_STORAGE_KEY),
      adapter.get<StrengthLogEntry[]>(STRENGTH_LOGS_STORAGE_KEY),
      adapter.get<WorkoutLogEntry[]>(WORKOUT_LOGS_STORAGE_KEY),
      adapter.get<TimerLogEntry[]>(TIMER_LOGS_STORAGE_KEY),
      adapter.get<WorkoutRoutine[]>(ROUTINES_STORAGE_KEY),
      adapter.get<WeeklySchedule[]>(SCHEDULES_STORAGE_KEY),
    ]);

    const { data } = backup;
    if (data.settings) {
      const normalized = await saveSettings(migrateAndNormalizeSettings(data.settings));
      eventBus.emit('settings:updated', normalized);
    }
    await adapter.set(
      CUSTOM_TIMER_PRESETS_KEY,
      mergeRecordsById(asArray<CustomTimerPreset>(curPresets), data.timerPresets)
    );
    if (data.equipment) await adapter.set(EQUIPMENT_STORAGE_KEY, data.equipment);
    await adapter.set(
      CUSTOM_EXERCISES_STORAGE_KEY,
      mergeRecordsById(asArray<Exercise>(curExercises), data.customExercises)
    );
    await adapter.set(
      WOD_FAVORITES_STORAGE_KEY,
      Array.from(new Set([...asArray<string>(curFavs), ...data.favoriteWods]))
    );
    await adapter.set(
      CHALLENGE_LOGS_STORAGE_KEY,
      mergeRecordsById(asArray<ChallengeLogEntry>(curChallenges), data.challengeHistory)
    );
    const incomingGtg = data.activeGrooveSessions[0];
    if (incomingGtg) {
      if (!curGtg || getRecordTimestamp(incomingGtg) >= getRecordTimestamp(curGtg)) {
        await adapter.set(GTG_DAILY_STORAGE_KEY, incomingGtg);
      }
    }
    const incoming30d = normalizeIranian30d(data.iranian30dProgress);
    if (incoming30d) {
      if (!curIranian30d || getRecordTimestamp(incoming30d) >= getRecordTimestamp(curIranian30d)) {
        await adapter.set(IRANIAN_30D_STORAGE_KEY, incoming30d);
      }
    }
    if (data.deckOfPainConfig) {
      await adapter.set(DECK_OF_PAIN_CONFIG_STORAGE_KEY, data.deckOfPainConfig);
    }
    if (data.profile) {
      await adapter.set(USER_PROFILE_STORAGE_KEY, normalizeUserProfile(data.profile));
    }
    await adapter.set(
      WEIGHT_LOGS_STORAGE_KEY,
      mergeRecordsById(asArray<WeightEntry>(curWeights), data.weightLogs)
    );
    await adapter.set(
      TYPED_GOALS_STORAGE_KEY,
      mergeRecordsById(asArray<TypedGoal>(curGoals), data.typedGoals)
    );
    await adapter.set(
      STRENGTH_LOGS_STORAGE_KEY,
      mergeRecordsById(asArray<StrengthLogEntry>(curStrengthLogs), data.strengthLogs)
    );
    await adapter.set(
      WORKOUT_LOGS_STORAGE_KEY,
      mergeRecordsById(asArray<WorkoutLogEntry>(curWorkouts), data.workoutHistory)
    );
    await adapter.set(
      TIMER_LOGS_STORAGE_KEY,
      mergeRecordsById(asArray<TimerLogEntry>(curTimers), data.timerLogs)
    );
    await adapter.set(
      ROUTINES_STORAGE_KEY,
      mergeRecordsById(asArray<WorkoutRoutine>(curRoutines), data.routines)
    );
    await adapter.set(
      SCHEDULES_STORAGE_KEY,
      mergeRecordsById(asArray<WeeklySchedule>(curSchedules), data.schedules)
    );
  }

  const counts = countBackupRecords(backup.data);
  const importedRecords = Object.values(counts).reduce((sum, n) => sum + n, 0);

  eventBus.emit('storage:imported', { importedKeys: importedRecords });
  eventBus.emit('exercises:updated', { customCount: backup.data.customExercises.length });
  eventBus.emit('profile:updated', { type: 'profile' });
  eventBus.emit('routines:updated', { type: 'routine' });
  eventBus.emit('routines:updated', { type: 'schedule' });

  return { importedRecords, rollbackSaved };
}

export async function hasRollbackSnapshot(): Promise<boolean> {
  const adapter = await getStorageAdapter();
  const snap = await adapter.get<YalBackupFile>(ROLLBACK_SNAPSHOT_KEY);
  return !!snap && snap.app === 'YAL';
}

export async function restoreRollbackSnapshot(): Promise<boolean> {
  const adapter = await getStorageAdapter();
  const snap = await adapter.get<YalBackupFile>(ROLLBACK_SNAPSHOT_KEY);
  if (!snap || snap.app !== 'YAL') return false;
  await restorePortableBackup(snap, 'replace');
  await adapter.remove(ROLLBACK_SNAPSHOT_KEY);
  return true;
}

export async function getStorageBreakdown(): Promise<StorageBreakdown> {
  const adapter = await getStorageAdapter();
  const [
    settings,
    timerPresets,
    equipment,
    customExercises,
    favoriteWods,
    workoutHistory,
    challengeHistory,
    gtgDaily,
    iranian30d,
    deckOfPainConfig,
    profile,
    weightLogs,
    typedGoals,
    strengthLogs,
    timerLogs,
    routines,
    schedules,
  ] = await Promise.all([
    adapter.get(SETTINGS_STORAGE_KEY),
    adapter.get(CUSTOM_TIMER_PRESETS_KEY),
    adapter.get(EQUIPMENT_STORAGE_KEY),
    adapter.get(CUSTOM_EXERCISES_STORAGE_KEY),
    adapter.get(WOD_FAVORITES_STORAGE_KEY),
    adapter.get(WORKOUT_LOGS_STORAGE_KEY),
    adapter.get(CHALLENGE_LOGS_STORAGE_KEY),
    adapter.get(GTG_DAILY_STORAGE_KEY),
    adapter.get(IRANIAN_30D_STORAGE_KEY),
    adapter.get(DECK_OF_PAIN_CONFIG_STORAGE_KEY),
    adapter.get(USER_PROFILE_STORAGE_KEY),
    adapter.get(WEIGHT_LOGS_STORAGE_KEY),
    adapter.get(TYPED_GOALS_STORAGE_KEY),
    adapter.get(STRENGTH_LOGS_STORAGE_KEY),
    adapter.get(TIMER_LOGS_STORAGE_KEY),
    adapter.get(ROUTINES_STORAGE_KEY),
    adapter.get(SCHEDULES_STORAGE_KEY),
  ]);

  const settingsBytes = byteSize(settings) + byteSize(timerPresets) + byteSize(equipment);
  const workoutsBytes = byteSize(favoriteWods) + byteSize(workoutHistory) + byteSize(timerLogs);
  const routinesBytes = byteSize(routines) + byteSize(schedules);
  const challengesBytes =
    byteSize(challengeHistory) +
    byteSize(gtgDaily) +
    byteSize(iranian30d) +
    byteSize(deckOfPainConfig);
  const customExercisesBytes = byteSize(customExercises);
  const profileBytes =
    byteSize(profile) + byteSize(weightLogs) + byteSize(typedGoals) + byteSize(strengthLogs);

  return {
    settingsBytes,
    workoutsBytes,
    routinesBytes,
    challengesBytes,
    customExercisesBytes,
    profileBytes,
    totalBytes:
      settingsBytes +
      workoutsBytes +
      routinesBytes +
      challengesBytes +
      customExercisesBytes +
      profileBytes,
  };
}

export async function factoryResetAllData(): Promise<void> {
  const adapter = await getStorageAdapter();
  await adapter.clear();
  try {
    localStorage.removeItem('yal:settings:boot');
  } catch {
    // ignore
  }
  eventBus.emit('storage:imported', { importedKeys: 0 });
  eventBus.emit('exercises:updated', { customCount: 0 });
  eventBus.emit('profile:updated', { type: 'profile' });
  eventBus.emit('routines:updated', { type: 'routine' });
  eventBus.emit('routines:updated', { type: 'schedule' });
}
