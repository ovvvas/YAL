import type { StorageExportEnvelope } from '../types';

export interface StorageAdapter {
  readonly driverName: 'indexeddb' | 'localstorage' | 'memory';
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T): Promise<void>;
  remove(key: string): Promise<void>;
  keys(): Promise<string[]>;
  clear(): Promise<void>;
  getUsageBytes(): Promise<number>;
  exportAll(): Promise<StorageExportEnvelope>;
  importAll(envelope: StorageExportEnvelope): Promise<{ importedKeys: number }>;
}
