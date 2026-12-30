export type LanguageCode = 'fa' | 'en';
export type VoiceLanguage = 'fa' | 'en' | 'dual';
export type NumeralStyle = 'fa' | 'en';
export type ThemeMode = 'system' | 'light' | 'dark' | 'amoled';
export type ResolvedTheme = 'light' | 'dark' | 'amoled';
export type FontScale = 'sm' | 'md' | 'lg';
export type UnitSystem = 'metric' | 'imperial';

export type NavRoute =
  | 'dashboard'
  | 'workouts'
  | 'timer'
  | 'challenges'
  | 'library'
  | 'profile'
  | 'settings';

export interface AppSettings {
  schemaVersion: number;
  language: LanguageCode;
  numeralStyle: NumeralStyle;
  themeMode: ThemeMode;
  accentColor: string;
  fontScale: FontScale;
  keepScreenAwake: boolean;
  soundEnabled: boolean;
  voiceLanguage: VoiceLanguage;
  beepVolume: number;
  hapticsEnabled: boolean;
  countdownLeadInSeconds: number;
  unitSystem: UnitSystem;
}

export interface AccentPreset {
  id: string;
  hex: string;
  hoverHex: string;
  softLight: string;
  softDark: string;
  ring: string;
  foreground: string;
  labelKey:
    | 'accent.vermilion'
    | 'accent.emerald'
    | 'accent.cobalt'
    | 'accent.crimson'
    | 'accent.amber'
    | 'accent.violet';
}

export interface StorageExportEnvelope {
  app: 'YAL';
  schemaVersion: number;
  exportedAt: string;
  driver: 'indexeddb' | 'localstorage' | 'memory';
  entries: Record<string, unknown>;
}

export const SETTINGS_SCHEMA_VERSION = 1;
export const APP_VERSION = '1.0.0';
export const SETTINGS_STORAGE_KEY = 'yal:settings';
export const SETTINGS_BOOT_MIRROR_KEY = 'yal:settings:boot';

export const DEFAULT_SETTINGS: AppSettings = {
  schemaVersion: SETTINGS_SCHEMA_VERSION,
  language: 'en',
  numeralStyle: 'en',
  themeMode: 'system',
  accentColor: '#EA580C',
  fontScale: 'md',
  keepScreenAwake: true,
  soundEnabled: true,
  voiceLanguage: 'en',
  beepVolume: 80,
  hapticsEnabled: true,
  countdownLeadInSeconds: 3,
  unitSystem: 'metric',
};
