import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { eventBus } from '../events/eventBus';
import { getDirection, translate, type TranslationKey } from '../i18n';
import { getStorageAdapter, isValidBackupEnvelope } from '../storage/adapters';
import {
  loadSettings,
  migrateAndNormalizeSettings,
  readBootSettingsSync,
  resetSettings as resetStoredSettings,
  saveSettings,
} from '../storage/settingsRepository';
import { findAccentPreset } from '../theme/accents';
import {
  SETTINGS_STORAGE_KEY,
  type AppSettings,
  type ResolvedTheme,
  type StorageExportEnvelope,
} from '../types';

interface AppContextValue {
  settings: AppSettings;
  hydrated: boolean;
  resolvedTheme: ResolvedTheme;
  direction: 'rtl' | 'ltr';
  storageDriver: 'indexeddb' | 'localstorage' | 'memory';
  storageUsageBytes: number;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  resetAllSettings: () => Promise<void>;
  refreshStorageStats: () => Promise<void>;
  exportBackup: () => Promise<StorageExportEnvelope>;
  importBackup: (rawJson: string) => Promise<{ importedKeys: number }>;
}

const AppSettingsContext = createContext<AppContextValue | null>(null);

function resolveSystemTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyDocumentPreferences(settings: AppSettings, resolved: ResolvedTheme): void {
  const root = document.documentElement;
  const dir = getDirection(settings.language);
  const preset = findAccentPreset(settings.accentColor);
  const isDarkSurface = resolved === 'dark' || resolved === 'amoled';

  root.setAttribute('lang', settings.language);
  root.setAttribute('dir', dir);
  root.setAttribute('data-numerals', settings.numeralStyle);
  root.setAttribute('data-font-scale', settings.fontScale);

  root.classList.remove('dark', 'amoled');
  if (resolved === 'dark') {
    root.classList.add('dark');
  } else if (resolved === 'amoled') {
    root.classList.add('dark', 'amoled');
  }

  root.style.setProperty('--accent', preset.hex);
  root.style.setProperty('--accent-hover', preset.hoverHex);
  root.style.setProperty('--accent-soft', isDarkSurface ? preset.softDark : preset.softLight);
  root.style.setProperty('--accent-ring', preset.ring);
  root.style.setProperty('--accent-foreground', preset.foreground);

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute(
      'content',
      resolved === 'amoled' ? '#000000' : resolved === 'dark' ? '#0E1116' : '#F7F8FA'
    );
  }
}

export function AppSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(() => readBootSettingsSync());
  const [hydrated, setHydrated] = useState(false);
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(
    () => resolveSystemTheme() === 'dark'
  );
  const [storageDriver, setStorageDriver] = useState<'indexeddb' | 'localstorage' | 'memory'>(
    'indexeddb'
  );
  const [storageUsageBytes, setStorageUsageBytes] = useState(0);

  const resolvedTheme: ResolvedTheme = useMemo(() => {
    if (settings.themeMode === 'system') {
      return systemPrefersDark ? 'dark' : 'light';
    }
    return settings.themeMode;
  }, [settings.themeMode, systemPrefersDark]);

  const direction = getDirection(settings.language);

  // Track OS theme preference changes for "system" mode
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event: MediaQueryListEvent) => {
      setSystemPrefersDark(event.matches);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Apply DOM attributes & CSS variables immediately on any setting change
  useEffect(() => {
    applyDocumentPreferences(settings, resolvedTheme);
  }, [settings, resolvedTheme]);

  const refreshStorageStats = useCallback(async () => {
    const adapter = await getStorageAdapter();
    setStorageDriver(adapter.driverName);
    const bytes = await adapter.getUsageBytes();
    setStorageUsageBytes(bytes);
  }, []);

  // Hydrate persisted settings from StorageAdapter on mount
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const loaded = await loadSettings();
        if (!active) return;
        setSettings(loaded);
        await refreshStorageStats();
      } finally {
        if (active) setHydrated(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshStorageStats]);

  const updateSettings = useCallback(
    async (patch: Partial<AppSettings>) => {
      setSettings((prev) => {
        const next = migrateAndNormalizeSettings({ ...prev, ...patch });
        void saveSettings(next).then(() => {
          eventBus.emit('settings:updated', next);
          void refreshStorageStats();
        });
        return next;
      });
    },
    [refreshStorageStats]
  );

  const resetAllSettings = useCallback(async () => {
    const defaults = await resetStoredSettings();
    setSettings(defaults);
    eventBus.emit('settings:reset', defaults);
    await refreshStorageStats();
  }, [refreshStorageStats]);

  const exportBackup = useCallback(async (): Promise<StorageExportEnvelope> => {
    const adapter = await getStorageAdapter();
    return adapter.exportAll();
  }, []);

  const importBackup = useCallback(
    async (rawJson: string): Promise<{ importedKeys: number }> => {
      const parsed: unknown = JSON.parse(rawJson);
      if (!isValidBackupEnvelope(parsed)) {
        throw new Error('INVALID_BACKUP_ENVELOPE');
      }
      const adapter = await getStorageAdapter();
      const result = await adapter.importAll(parsed);
      const maybeSettings = parsed.entries[SETTINGS_STORAGE_KEY];
      if (maybeSettings) {
        const normalized = await saveSettings(migrateAndNormalizeSettings(maybeSettings));
        setSettings(normalized);
        eventBus.emit('settings:updated', normalized);
      }
      eventBus.emit('storage:imported', result);
      await refreshStorageStats();
      return result;
    },
    [refreshStorageStats]
  );

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) =>
      translate(settings.language, key, params),
    [settings.language]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      settings,
      hydrated,
      resolvedTheme,
      direction,
      storageDriver,
      storageUsageBytes,
      t,
      updateSettings,
      resetAllSettings,
      refreshStorageStats,
      exportBackup,
      importBackup,
    }),
    [
      settings,
      hydrated,
      resolvedTheme,
      direction,
      storageDriver,
      storageUsageBytes,
      t,
      updateSettings,
      resetAllSettings,
      refreshStorageStats,
      exportBackup,
      importBackup,
    ]
  );

  return <AppSettingsContext.Provider value={value}>{children}</AppSettingsContext.Provider>;
}

export function useAppSettings(): AppContextValue {
  const ctx = useContext(AppSettingsContext);
  if (!ctx) {
    throw new Error('useAppSettings must be used inside AppSettingsProvider');
  }
  return ctx;
}
