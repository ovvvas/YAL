import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SETTINGS_STORAGE_KEY } from '../../core/types';
import {
  computeSha256,
  mergeRecordsById,
  validateAndMigrateBackup,
} from './backupService';
import { LocalOnlySyncProvider } from './syncProvider';
import { BACKUP_SCHEMA_VERSION } from './types';

describe('Sync, Backup & Schema Migration', () => {
  it('migrates schemaVersion 1 flat envelope cleanly to latest schema and normalizes legacy gender', async () => {
    const v1Payload = {
      app: 'YAL',
      schemaVersion: 1,
      exportedAt: '2026-11-01T12:00:00.000Z',
      driver: 'indexeddb',
      entries: {
        [SETTINGS_STORAGE_KEY]: {
          language: 'fa',
          themeMode: 'amoled',
          accentColor: '#EA580C',
        },
        'yal:wods:favorites': ['cindy', 'murph'],
        'yal:profile': {
          displayName: 'Legacy User',
          gender: 'prefer-not-to-say',
        },
        'yal:profile:weights': [
          { id: 'w1', dateKey: '2026-11-01', weightKg: 78, createdAt: '2026-11-01T08:00:00.000Z' },
        ],
        'yal:challenges:gtg-daily': {
          dateKey: '2026-11-01',
          reminderIntervalMin: 60,
          targets: [],
          updatedAt: '2026-11-01T10:00:00.000Z',
        },
      },
    };

    const result = await validateAndMigrateBackup(JSON.stringify(v1Payload));
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.sourceSchemaVersion, 1);
    assert.equal(result.migrated, true);
    assert.equal(result.backup.schemaVersion, BACKUP_SCHEMA_VERSION);
    assert.equal(result.backup.data.settings?.language, 'fa');
    assert.equal(result.backup.data.settings?.themeMode, 'amoled');
    assert.equal(result.backup.data.profile?.gender, 'male');
    assert.deepEqual(result.backup.data.favoriteWods, ['cindy', 'murph']);
    assert.equal(result.counts.weightLogs, 1);
    assert.equal(result.counts.activeGrooveSessions, 1);
  });

  it('migrates schemaVersion 2 backup to schemaVersion 3 and normalizes legacy gender', async () => {
    const v2Data = {
      settings: null,
      timerPresets: [],
      equipment: null,
      customExercises: [],
      favoriteWods: ['cindy'],
      customWods: [],
      challengeHistory: [],
      activeGrooveSessions: [],
      profile: {
        displayName: 'Athlete',
        gender: 'other',
      },
      weightLogs: [],
      workoutHistory: [],
      timerLogs: [],
    };
    const sha256 = await computeSha256(JSON.stringify(v2Data));
    const result = await validateAndMigrateBackup(
      JSON.stringify({
        app: 'YAL',
        schemaVersion: 2,
        exportedAt: '2026-12-20T12:00:00.000Z',
        integrity: { sha256 },
        data: v2Data,
      })
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.sourceSchemaVersion, 2);
    assert.equal(result.migrated, true);
    assert.equal(result.backup.schemaVersion, BACKUP_SCHEMA_VERSION);
    assert.equal(result.backup.data.profile?.gender, 'male');
    assert.deepEqual(result.backup.data.typedGoals, []);
    assert.deepEqual(result.backup.data.strengthLogs, []);
    assert.deepEqual(result.backup.data.routines, []);
    assert.deepEqual(result.backup.data.schedules, []);
    assert.equal(result.backup.data.iranian30dProgress, null);
  });

  it('rejects malformed, wrong-app, future-schema, and checksum-corrupted backups', async () => {
    const badJson = await validateAndMigrateBackup('{not json');
    assert.equal(badJson.ok, false);
    if (!badJson.ok) assert.equal(badJson.errorCode, 'INVALID_JSON');

    const wrongApp = await validateAndMigrateBackup(
      JSON.stringify({ app: 'OTHER', schemaVersion: 3, data: {} })
    );
    assert.equal(wrongApp.ok, false);
    if (!wrongApp.ok) assert.equal(wrongApp.errorCode, 'INVALID_APP');

    const futureSchema = await validateAndMigrateBackup(
      JSON.stringify({ app: 'YAL', schemaVersion: 99, data: {} })
    );
    assert.equal(futureSchema.ok, false);
    if (!futureSchema.ok) assert.equal(futureSchema.errorCode, 'UNSUPPORTED_SCHEMA');

    const tamperedData = { settings: null, favoriteWods: ['fran'] };
    const goodHash = await computeSha256(JSON.stringify({ settings: null, favoriteWods: ['cindy'] }));
    const mismatch = await validateAndMigrateBackup(
      JSON.stringify({
        app: 'YAL',
        schemaVersion: 3,
        exportedAt: '2026-12-29T12:00:00.000Z',
        integrity: { sha256: goodHash },
        data: tamperedData,
      })
    );
    assert.equal(mismatch.ok, false);
    if (!mismatch.ok) assert.equal(mismatch.errorCode, 'CHECKSUM_MISMATCH');
  });

  it('validates v3 backup with goals, strength logs, routines, schedules, iranian30d, and SHA-256 checksum', async () => {
    const data = {
      settings: null,
      timerPresets: [],
      equipment: null,
      customExercises: [],
      favoriteWods: ['cindy'],
      customWods: [],
      challengeHistory: [],
      activeGrooveSessions: [],
      iranian30dProgress: {
        level: 'intermediate',
        completedDays: [1, 2, 3],
        selectedDay: 4,
        updatedAt: '2026-12-29T10:00:00.000Z',
      },
      profile: {
        displayName: 'Sara',
        gender: 'female',
      },
      weightLogs: [],
      typedGoals: [{ id: 'g1', type: 'BODY_WEIGHT', targetValue: 60 }],
      strengthLogs: [{ id: 's1', exerciseId: 'squat', sets: 3, reps: 8, weightKg: 50 }],
      workoutHistory: [],
      timerLogs: [],
      routines: [{ id: 'r1', title: 'Push Day' }],
      schedules: [{ id: 'sch1', name: 'Weekly Split', days: [] }],
    };
    const sha256 = await computeSha256(JSON.stringify(data));
    const result = await validateAndMigrateBackup(
      JSON.stringify({
        app: 'YAL',
        schemaVersion: BACKUP_SCHEMA_VERSION,
        exportedAt: '2026-12-29T12:00:00.000Z',
        integrity: { sha256 },
        data,
      })
    );
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.migrated, false);
      assert.equal(result.backup.data.profile?.gender, 'female');
      assert.equal(result.counts.favoriteWods, 1);
      assert.equal(result.counts.iranian30dProgress, 3);
      assert.equal(result.counts.typedGoals, 1);
      assert.equal(result.counts.strengthLogs, 1);
      assert.equal(result.counts.routines, 1);
      assert.equal(result.counts.schedules, 1);
    }
  });

  it('merges records by ID picking newer updatedAt/deletedAt timestamps', () => {
    const existing = [
      { id: 'a', val: 'old', updatedAt: '2026-12-01T10:00:00.000Z' },
      { id: 'b', val: 'keep', updatedAt: '2026-12-05T10:00:00.000Z' },
    ];
    const incoming = [
      { id: 'a', val: 'new', updatedAt: '2026-12-02T10:00:00.000Z' },
      { id: 'b', val: 'stale', updatedAt: '2026-12-03T10:00:00.000Z' },
      { id: 'c', val: 'added', updatedAt: '2026-12-04T10:00:00.000Z' },
    ];
    const merged = mergeRecordsById(existing, incoming);
    assert.equal(merged.length, 3);
    assert.equal(merged.find((x) => x.id === 'a')?.val, 'new');
    assert.equal(merged.find((x) => x.id === 'b')?.val, 'keep');
    assert.equal(merged.find((x) => x.id === 'c')?.val, 'added');
  });

  it('implements LocalOnlySyncProvider with LWW conflict resolution', async () => {
    const provider = new LocalOnlySyncProvider();
    const status = await provider.getStatus();
    assert.equal(status.mode, 'local-only');
    assert.equal(status.connected, false);

    const resolved = await provider.resolveConflict({
      id: 'x1',
      collection: 'workouts',
      local: {
        id: 'x1',
        collection: 'workouts',
        payload: { v: 1 },
        updatedAt: '2026-12-01T00:00:00.000Z',
        deletedAt: null,
      },
      remote: {
        id: 'x1',
        collection: 'workouts',
        payload: { v: 2 },
        updatedAt: '2026-12-02T00:00:00.000Z',
        deletedAt: null,
      },
    });
    assert.deepEqual(resolved.payload, { v: 2 });
  });
});
