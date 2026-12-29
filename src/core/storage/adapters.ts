import { SETTINGS_SCHEMA_VERSION, type StorageExportEnvelope } from '../types';
import type { StorageAdapter } from './types';

const DB_NAME = 'yal_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'kv_store';
const LS_PREFIX = 'yal_kv:';

function measureByteSize(entries: Record<string, unknown>): number {
  const json = JSON.stringify(entries);
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(json).length;
  }
  return json.length * 2;
}

class MemoryStorageAdapter implements StorageAdapter {
  readonly driverName = 'memory' as const;
  private store = new Map<string, unknown>();

  async get<T>(key: string): Promise<T | null> {
    if (!this.store.has(key)) return null;
    return this.store.get(key) as T;
  }

  async set<T>(key: string, value: T): Promise<void> {
    this.store.set(key, value);
  }

  async remove(key: string): Promise<void> {
    this.store.delete(key);
  }

  async keys(): Promise<string[]> {
    return Array.from(this.store.keys());
  }

  async clear(): Promise<void> {
    this.store.clear();
  }

  async getUsageBytes(): Promise<number> {
    const obj: Record<string, unknown> = {};
    this.store.forEach((v, k) => {
      obj[k] = v;
    });
    return measureByteSize(obj);
  }

  async exportAll(): Promise<StorageExportEnvelope> {
    const entries: Record<string, unknown> = {};
    this.store.forEach((v, k) => {
      entries[k] = v;
    });
    return {
      app: 'YAL',
      schemaVersion: SETTINGS_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      driver: this.driverName,
      entries,
    };
  }

  async importAll(envelope: StorageExportEnvelope): Promise<{ importedKeys: number }> {
    const entries = Object.entries(envelope.entries);
    for (const [key, value] of entries) {
      this.store.set(key, value);
    }
    return { importedKeys: entries.length };
  }
}

class LocalStorageAdapter implements StorageAdapter {
  readonly driverName = 'localstorage' as const;

  async get<T>(key: string): Promise<T | null> {
    try {
      const raw = localStorage.getItem(LS_PREFIX + key);
      if (raw === null) return null;
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async set<T>(key: string, value: T): Promise<void> {
    localStorage.setItem(LS_PREFIX + key, JSON.stringify(value));
  }

  async remove(key: string): Promise<void> {
    localStorage.removeItem(LS_PREFIX + key);
  }

  async keys(): Promise<string[]> {
    const result: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(LS_PREFIX)) {
        result.push(k.slice(LS_PREFIX.length));
      }
    }
    return result;
  }

  async clear(): Promise<void> {
    const existing = await this.keys();
    for (const key of existing) {
      localStorage.removeItem(LS_PREFIX + key);
    }
  }

  async getUsageBytes(): Promise<number> {
    const allKeys = await this.keys();
    const entries: Record<string, unknown> = {};
    for (const key of allKeys) {
      entries[key] = await this.get(key);
    }
    return measureByteSize(entries);
  }

  async exportAll(): Promise<StorageExportEnvelope> {
    const allKeys = await this.keys();
    const entries: Record<string, unknown> = {};
    for (const key of allKeys) {
      entries[key] = await this.get(key);
    }
    return {
      app: 'YAL',
      schemaVersion: SETTINGS_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      driver: this.driverName,
      entries,
    };
  }

  async importAll(envelope: StorageExportEnvelope): Promise<{ importedKeys: number }> {
    const entries = Object.entries(envelope.entries);
    for (const [key, value] of entries) {
      await this.set(key, value);
    }
    return { importedKeys: entries.length };
  }
}

class IndexedDBStorageAdapter implements StorageAdapter {
  readonly driverName = 'indexeddb' as const;
  private dbPromise: Promise<IDBDatabase>;

  constructor() {
    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('IndexedDB open error'));
    });
  }

  private async runTx<R>(
    mode: IDBTransactionMode,
    op: (store: IDBObjectStore) => IDBRequest<R>
  ): Promise<R> {
    const db = await this.dbPromise;
    return new Promise<R>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, mode);
      const store = tx.objectStore(STORE_NAME);
      const request = op(store);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('IndexedDB transaction failed'));
    });
  }

  async get<T>(key: string): Promise<T | null> {
    const value = await this.runTx<T | undefined>('readonly', (store) => store.get(key));
    return value === undefined ? null : value;
  }

  async set<T>(key: string, value: T): Promise<void> {
    await this.runTx('readwrite', (store) => store.put(value, key));
  }

  async remove(key: string): Promise<void> {
    await this.runTx('readwrite', (store) => store.delete(key));
  }

  async keys(): Promise<string[]> {
    const rawKeys = await this.runTx<IDBValidKey[]>('readonly', (store) => store.getAllKeys());
    return rawKeys.map((k) => String(k));
  }

  async clear(): Promise<void> {
    await this.runTx('readwrite', (store) => store.clear());
  }

  async getUsageBytes(): Promise<number> {
    const envelope = await this.exportAll();
    return measureByteSize(envelope.entries);
  }

  async exportAll(): Promise<StorageExportEnvelope> {
    const db = await this.dbPromise;
    const entries: Record<string, unknown> = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const keysReq = store.getAllKeys();
      const valsReq = store.getAll();
      tx.oncomplete = () => {
        const result: Record<string, unknown> = {};
        const keys = keysReq.result ?? [];
        const vals = valsReq.result ?? [];
        keys.forEach((k, idx) => {
          result[String(k)] = vals[idx];
        });
        resolve(result);
      };
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB export failed'));
    });

    return {
      app: 'YAL',
      schemaVersion: SETTINGS_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      driver: this.driverName,
      entries,
    };
  }

  async importAll(envelope: StorageExportEnvelope): Promise<{ importedKeys: number }> {
    const db = await this.dbPromise;
    const list = Object.entries(envelope.entries);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const [key, value] of list) {
        store.put(value, key);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB import failed'));
    });
    return { importedKeys: list.length };
  }
}

let cachedAdapter: StorageAdapter | null = null;
let initPromise: Promise<StorageAdapter> | null = null;

export async function getStorageAdapter(): Promise<StorageAdapter> {
  if (cachedAdapter) return cachedAdapter;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const idb = new IndexedDBStorageAdapter();
      await idb.keys();
      cachedAdapter = idb;
      return idb;
    } catch {
      try {
        const probeKey = '__yal_ls_probe__';
        localStorage.setItem(probeKey, '1');
        localStorage.removeItem(probeKey);
        const ls = new LocalStorageAdapter();
        cachedAdapter = ls;
        return ls;
      } catch {
        const mem = new MemoryStorageAdapter();
        cachedAdapter = mem;
        return mem;
      }
    }
  })();

  return initPromise;
}

export function isValidBackupEnvelope(data: unknown): data is StorageExportEnvelope {
  if (!data || typeof data !== 'object') return false;
  const candidate = data as Partial<StorageExportEnvelope>;
  return (
    candidate.app === 'YAL' &&
    typeof candidate.schemaVersion === 'number' &&
    typeof candidate.exportedAt === 'string' &&
    typeof candidate.entries === 'object' &&
    candidate.entries !== null &&
    !Array.isArray(candidate.entries)
  );
}
