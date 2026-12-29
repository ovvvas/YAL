import type { AppSettings } from '../../core/types';
import type { ChallengeLogEntry, GtgDailySession } from '../challenges/types';
import type { EquipmentProfile } from '../equipment/types';
import type { Exercise } from '../exercises/types';
import type { TimerLogEntry, UserProfile, WeightEntry } from '../profile/types';
import type { CustomTimerPreset } from '../timer/engine/types';
import type { Wod, WorkoutLogEntry } from '../wods/types';

export const BACKUP_SCHEMA_VERSION = 2;
export const ROLLBACK_SNAPSHOT_KEY = 'yal:sync:rollback-snapshot';

export interface BackupCounts {
  settings: number;
  timerPresets: number;
  customExercises: number;
  favoriteWods: number;
  customWods: number;
  challengeHistory: number;
  activeGrooveSessions: number;
  weightLogs: number;
  workoutHistory: number;
  timerLogs: number;
}

export interface BackupIntegrityMeta {
  counts: BackupCounts;
  sha256: string;
}

export interface YalBackupData {
  settings: AppSettings | null;
  timerPresets: CustomTimerPreset[];
  equipment: EquipmentProfile | null;
  customExercises: Exercise[];
  favoriteWods: string[];
  customWods: Wod[];
  challengeHistory: ChallengeLogEntry[];
  activeGrooveSessions: GtgDailySession[];
  profile: UserProfile | null;
  weightLogs: WeightEntry[];
  workoutHistory: WorkoutLogEntry[];
  timerLogs: TimerLogEntry[];
}

export interface YalBackupFile {
  app: 'YAL';
  schemaVersion: number;
  exportedAt: string;
  integrity?: BackupIntegrityMeta;
  data: YalBackupData;
}

export type RestoreMode = 'merge' | 'replace';

export type BackupErrorCode =
  | 'INVALID_JSON'
  | 'INVALID_APP'
  | 'UNSUPPORTED_SCHEMA'
  | 'CORRUPT_PAYLOAD'
  | 'CHECKSUM_MISMATCH';

export type BackupValidationResult =
  | {
      ok: true;
      backup: YalBackupFile;
      sourceSchemaVersion: number;
      migrated: boolean;
      counts: BackupCounts;
    }
  | {
      ok: false;
      errorCode: BackupErrorCode;
    };

export interface StorageBreakdown {
  settingsBytes: number;
  workoutsBytes: number;
  challengesBytes: number;
  customExercisesBytes: number;
  profileBytes: number;
  totalBytes: number;
}

/* ---------- Future-Ready Sync Provider Interface ---------- */
export interface SyncRecord<T = unknown> {
  id: string;
  collection: string;
  payload: T;
  updatedAt: string; // ISO 8601 UTC timestamp
  deletedAt: string | null; // soft-delete tombstone
}

export interface SyncDelta {
  cursor: string | null;
  records: SyncRecord[];
}

export interface SyncPullResult {
  nextCursor: string | null;
  records: SyncRecord[];
  hasMore: boolean;
}

export interface SyncConflict {
  id: string;
  collection: string;
  local: SyncRecord;
  remote: SyncRecord;
}

export interface SyncStatus {
  provider: string;
  connected: boolean;
  lastSyncedAt: string | null;
  pendingChanges: number;
  mode: 'local-only' | 'cloud';
}

/**
 * Decoupled sync contract so future backends (Google Drive, self-hosted API, etc.)
 * can plug in without modifying feature modules.
 */
export interface SyncProvider {
  readonly id: string;
  push(delta: SyncDelta): Promise<{ accepted: number; conflicts: SyncConflict[] }>;
  pull(cursor: string | null): Promise<SyncPullResult>;
  getStatus(): Promise<SyncStatus>;
  resolveConflict(conflict: SyncConflict): Promise<SyncRecord>;
}
