import {
  DEFAULT_SETTINGS,
  SETTINGS_BOOT_MIRROR_KEY,
  SETTINGS_SCHEMA_VERSION,
  SETTINGS_STORAGE_KEY,
  type AppSettings,
  type FontScale,
  type LanguageCode,
  type NumeralStyle,
  type ThemeMode,
  type UnitSystem,
  type VoiceLanguage,
} from '../types';
import { getStorageAdapter } from './adapters';

function isLanguage(v: unknown): v is LanguageCode {
  return v === 'fa' || v === 'en';
}
function isNumeralStyle(v: unknown): v is NumeralStyle {
  return v === 'fa' || v === 'en';
}
function isThemeMode(v: unknown): v is ThemeMode {
  return v === 'system' || v === 'light' || v === 'dark' || v === 'amoled';
}
function isFontScale(v: unknown): v is FontScale {
  return v === 'sm' || v === 'md' || v === 'lg';
}
function isUnitSystem(v: unknown): v is UnitSystem {
  return v === 'metric' || v === 'imperial';
}
function isVoiceLanguage(v: unknown): v is VoiceLanguage {
  return v === 'fa' || v === 'en' || v === 'dual';
}

export function migrateAndNormalizeSettings(raw: unknown): AppSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SETTINGS };
  }
  const input = raw as Partial<AppSettings>;

  const volume =
    typeof input.beepVolume === 'number' && Number.isFinite(input.beepVolume)
      ? Math.max(0, Math.min(100, Math.round(input.beepVolume)))
      : DEFAULT_SETTINGS.beepVolume;

  const leadIn =
    typeof input.countdownLeadInSeconds === 'number' &&
    Number.isFinite(input.countdownLeadInSeconds)
      ? Math.max(0, Math.min(10, Math.round(input.countdownLeadInSeconds)))
      : DEFAULT_SETTINGS.countdownLeadInSeconds;

  return {
    schemaVersion: SETTINGS_SCHEMA_VERSION,
    language: isLanguage(input.language) ? input.language : DEFAULT_SETTINGS.language,
    numeralStyle: isNumeralStyle(input.numeralStyle)
      ? input.numeralStyle
      : DEFAULT_SETTINGS.numeralStyle,
    themeMode: isThemeMode(input.themeMode) ? input.themeMode : DEFAULT_SETTINGS.themeMode,
    accentColor:
      typeof input.accentColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(input.accentColor)
        ? input.accentColor
        : DEFAULT_SETTINGS.accentColor,
    fontScale: isFontScale(input.fontScale) ? input.fontScale : DEFAULT_SETTINGS.fontScale,
    keepScreenAwake:
      typeof input.keepScreenAwake === 'boolean'
        ? input.keepScreenAwake
        : DEFAULT_SETTINGS.keepScreenAwake,
    soundEnabled:
      typeof input.soundEnabled === 'boolean' ? input.soundEnabled : DEFAULT_SETTINGS.soundEnabled,
    voiceLanguage: isVoiceLanguage(input.voiceLanguage)
      ? input.voiceLanguage
      : isLanguage(input.language)
        ? input.language
        : DEFAULT_SETTINGS.voiceLanguage,
    beepVolume: volume,
    hapticsEnabled:
      typeof input.hapticsEnabled === 'boolean'
        ? input.hapticsEnabled
        : DEFAULT_SETTINGS.hapticsEnabled,
    countdownLeadInSeconds: leadIn,
    unitSystem: isUnitSystem(input.unitSystem) ? input.unitSystem : DEFAULT_SETTINGS.unitSystem,
  };
}

export function writeBootMirror(settings: AppSettings): void {
  try {
    localStorage.setItem(
      SETTINGS_BOOT_MIRROR_KEY,
      JSON.stringify({
        language: settings.language,
        themeMode: settings.themeMode,
        fontScale: settings.fontScale,
        accentColor: settings.accentColor,
      })
    );
  } catch {
    // Ignore restricted storage environments
  }
}

export function readBootSettingsSync(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_BOOT_MIRROR_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return migrateAndNormalizeSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function loadSettings(): Promise<AppSettings> {
  const storage = await getStorageAdapter();
  const stored = await storage.get<unknown>(SETTINGS_STORAGE_KEY);
  const normalized = migrateAndNormalizeSettings(stored);
  if (!stored) {
    await storage.set(SETTINGS_STORAGE_KEY, normalized);
  }
  writeBootMirror(normalized);
  return normalized;
}

export async function saveSettings(settings: AppSettings): Promise<AppSettings> {
  const normalized = migrateAndNormalizeSettings(settings);
  const storage = await getStorageAdapter();
  await storage.set(SETTINGS_STORAGE_KEY, normalized);
  writeBootMirror(normalized);
  return normalized;
}

export async function resetSettings(): Promise<AppSettings> {
  const defaults: AppSettings = { ...DEFAULT_SETTINGS };
  const storage = await getStorageAdapter();
  await storage.set(SETTINGS_STORAGE_KEY, defaults);
  writeBootMirror(defaults);
  return defaults;
}
