import type {
  SyncConflict,
  SyncDelta,
  SyncProvider,
  SyncPullResult,
  SyncRecord,
  SyncStatus,
} from './types';

/**
 * Default zero-server SyncProvider used by YAL in offline/local-first mode.
 * Resolves conflicts deterministically using Last-Write-Wins (updatedAt / deletedAt).
 */
export class LocalOnlySyncProvider implements SyncProvider {
  readonly id = 'local-only';

  async push(_delta: SyncDelta): Promise<{ accepted: number; conflicts: SyncConflict[] }> {
    return { accepted: 0, conflicts: [] };
  }

  async pull(cursor: string | null): Promise<SyncPullResult> {
    return { nextCursor: cursor, records: [], hasMore: false };
  }

  async getStatus(): Promise<SyncStatus> {
    return {
      provider: this.id,
      connected: false,
      lastSyncedAt: null,
      pendingChanges: 0,
      mode: 'local-only',
    };
  }

  async resolveConflict(conflict: SyncConflict): Promise<SyncRecord> {
    const localTime = Date.parse(conflict.local.deletedAt ?? conflict.local.updatedAt) || 0;
    const remoteTime = Date.parse(conflict.remote.deletedAt ?? conflict.remote.updatedAt) || 0;
    return remoteTime >= localTime ? conflict.remote : conflict.local;
  }
}

export const defaultSyncProvider: SyncProvider = new LocalOnlySyncProvider();
