import { useState } from 'react';
import { Check, ChevronRight, Volume2 } from 'lucide-react';
import {
  isHapticsSupported,
  isSpeechSupported,
  playCueBeep,
  speakBilingualAnnouncement,
  triggerHaptic,
  wakeLockService,
} from '../../core/audio/feedbackService';
import { useAppSettings } from '../../core/context/AppSettingsContext';
import { translate } from '../../core/i18n';
import { ACCENT_PRESETS } from '../../core/theme/accents';
import {
  APP_VERSION,
  type FontScale,
  type LanguageCode,
  type NumeralStyle,
  type ThemeMode,
  type UnitSystem,
  type VoiceLanguage,
} from '../../core/types';
import { cn } from '../../core/utils/cn';
import {
  formatHeight,
  formatWeight,
  localizeDigits,
} from '../../core/utils/format';
import { PageHeader } from '../../shared/layout/PageHeader';
import {
  Button,
  Card,
  CardDivider,
  SegmentedControl,
  Slider,
  Toggle,
  useToast,
} from '../../shared/ui';
import { DataBackupPanel } from '../sync/components/DataBackupPanel';
import { BACKUP_SCHEMA_VERSION } from '../sync/types';
import { ComponentLibraryModal } from './ComponentLibraryModal';

export function SettingsView() {
  const { settings, t, updateSettings } = useAppSettings();
  const { showToast } = useToast();

  const [libraryOpen, setLibraryOpen] = useState(false);

  const wakeLockSupported = wakeLockService.isSupported();
  const hapticsSupported = isHapticsSupported();
  const speechSupported = isSpeechSupported();

  const handleLanguageChange = (language: LanguageCode) => {
    void updateSettings({
      language,
      numeralStyle: language === 'fa' ? 'fa' : 'en',
    });
  };

  const handleTestCue = () => {
    const played = playCueBeep('go', settings);
    triggerHaptic('success', settings);
    if (played) {
      speakBilingualAnnouncement(
        {
          en: translate('en', 'settings.workout.voiceTestPhrase'),
          fa: translate('fa', 'settings.workout.voiceTestPhrase'),
        },
        settings.voiceLanguage,
        settings
      );
      showToast(t('settings.workout.testFired'), 'success');
    } else {
      showToast(t('settings.workout.testMuted'), 'info');
    }
  };

  const sampleWeight = formatWeight(80, settings.unitSystem, settings.numeralStyle, settings.language);
  const sampleHeight = formatHeight(178, settings.unitSystem, settings.numeralStyle, settings.language);

  return (
    <div className="space-y-6">
      <PageHeader title={t('settings.title')} subtitle={t('settings.subtitle')} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Primary column */}
        <div className="lg:col-span-7 space-y-6">
          {/* 1. Appearance */}
          <section className="space-y-2.5">
            <h2 className="text-sm font-semibold text-[var(--text-secondary)] px-1">
              {t('settings.appearance.title')}
            </h2>
            <Card padding="none" className="overflow-hidden">
              {/* Theme mode */}
              <div className="p-5 space-y-3">
                <div>
                  <h3 className="text-base font-medium text-[var(--text-primary)]">
                    {t('settings.appearance.theme')}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                    {t('settings.appearance.themeDesc')}
                  </p>
                </div>
                <SegmentedControl<ThemeMode>
                  ariaLabel={t('settings.appearance.theme')}
                  value={settings.themeMode}
                  onChange={(themeMode) => void updateSettings({ themeMode })}
                  fullWidth
                  options={[
                    { value: 'system', label: t('theme.system') },
                    { value: 'light', label: t('theme.light') },
                    { value: 'dark', label: t('theme.dark') },
                    { value: 'amoled', label: t('theme.amoled') },
                  ]}
                />
              </div>

              <CardDivider />

              {/* Accent color */}
              <div className="p-5 space-y-3">
                <div>
                  <h3 className="text-base font-medium text-[var(--text-primary)]">
                    {t('settings.appearance.accent')}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                    {t('settings.appearance.accentDesc')}
                  </p>
                </div>
                <div
                  className="grid grid-cols-3 sm:grid-cols-6 gap-2"
                  role="radiogroup"
                  aria-label={t('settings.appearance.accent')}
                >
                  {ACCENT_PRESETS.map((preset) => {
                    const selected =
                      settings.accentColor.toUpperCase() === preset.hex.toUpperCase();
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        aria-label={t(preset.labelKey)}
                        onClick={() => void updateSettings({ accentColor: preset.hex })}
                        className={cn(
                          'yal-focus flex flex-col items-center justify-center gap-1.5 min-h-[60px] rounded-[12px] border px-2 py-2 transition-all duration-150 cursor-pointer',
                          selected
                            ? 'border-[var(--text-primary)] bg-[var(--bg-surface-muted)]'
                            : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                        )}
                      >
                        <span
                          className="h-6 w-6 rounded-full flex items-center justify-center text-white shrink-0"
                          style={{ backgroundColor: preset.hex }}
                        >
                          {selected && <Check className="w-3.5 h-3.5" strokeWidth={2.75} />}
                        </span>
                        <span className="text-[11px] font-medium text-[var(--text-secondary)] whitespace-nowrap truncate max-w-full">
                          {t(preset.labelKey)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <CardDivider />

              {/* Font scale */}
              <div className="p-5 space-y-3">
                <div>
                  <h3 className="text-base font-medium text-[var(--text-primary)]">
                    {t('settings.appearance.fontScale')}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                    {t('settings.appearance.fontScaleDesc')}
                  </p>
                </div>
                <SegmentedControl<FontScale>
                  ariaLabel={t('settings.appearance.fontScale')}
                  value={settings.fontScale}
                  onChange={(fontScale) => void updateSettings({ fontScale })}
                  fullWidth
                  options={[
                    { value: 'sm', label: t('font.sm') },
                    { value: 'md', label: t('font.md') },
                    { value: 'lg', label: t('font.lg') },
                  ]}
                />
                <div className="pt-1 flex items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
                  <span>{t('settings.appearance.specimenLabel')}</span>
                  <span className="font-num font-semibold text-sm text-[var(--text-primary)] truncate">
                    {localizeDigits('12:00', settings.numeralStyle)} · {sampleWeight}
                  </span>
                </div>
              </div>
            </Card>
          </section>

          {/* 2. Language & Region */}
          <section className="space-y-2.5">
            <h2 className="text-sm font-semibold text-[var(--text-secondary)] px-1">
              {t('settings.region.title')}
            </h2>
            <Card padding="none" className="overflow-hidden">
              <div className="p-5 space-y-3">
                <div>
                  <h3 className="text-base font-medium text-[var(--text-primary)]">
                    {t('settings.region.language')}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                    {t('settings.region.languageDesc')}
                  </p>
                </div>
                <SegmentedControl<LanguageCode>
                  ariaLabel={t('settings.region.language')}
                  value={settings.language}
                  onChange={handleLanguageChange}
                  fullWidth
                  options={[
                    { value: 'en', label: t('lang.en') },
                    { value: 'fa', label: t('lang.fa') },
                  ]}
                />
              </div>

              <CardDivider />

              <div className="p-5 space-y-3">
                <div>
                  <h3 className="text-base font-medium text-[var(--text-primary)]">
                    {t('settings.region.numerals')}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                    {t('settings.region.numeralsDesc')}
                  </p>
                </div>
                <SegmentedControl<NumeralStyle>
                  ariaLabel={t('settings.region.numerals')}
                  value={settings.numeralStyle}
                  onChange={(numeralStyle) => void updateSettings({ numeralStyle })}
                  fullWidth
                  options={[
                    { value: 'en', label: t('numerals.en') },
                    { value: 'fa', label: t('numerals.fa') },
                  ]}
                />
              </div>

              <CardDivider />

              <div className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-base font-medium text-[var(--text-primary)]">
                      {t('settings.region.units')}
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                      {t('settings.region.unitsDesc')}
                    </p>
                  </div>
                </div>
                <SegmentedControl<UnitSystem>
                  ariaLabel={t('settings.region.units')}
                  value={settings.unitSystem}
                  onChange={(unitSystem) => void updateSettings({ unitSystem })}
                  fullWidth
                  options={[
                    { value: 'metric', label: t('units.metricShort') },
                    { value: 'imperial', label: t('units.imperialShort') },
                  ]}
                />
                <p className="text-xs text-[var(--text-muted)] font-num">
                  {t('settings.region.unitSample')}: {sampleWeight} · {sampleHeight}
                </p>
              </div>
            </Card>
          </section>
        </div>

        {/* Secondary column */}
        <div className="lg:col-span-5 space-y-6">
          {/* 3. Workout Defaults */}
          <section className="space-y-2.5">
            <h2 className="text-sm font-semibold text-[var(--text-secondary)] px-1">
              {t('settings.workout.title')}
            </h2>
            <Card padding="none" className="overflow-hidden">
              {/* Keep screen awake */}
              <div className="px-5 py-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <h3 className="text-base font-medium text-[var(--text-primary)]">
                    {t('settings.workout.keepAwake')}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                    {t('settings.workout.keepAwakeDesc')}
                  </p>
                  {!wakeLockSupported && (
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">
                      {t('common.unavailable')}
                    </p>
                  )}
                </div>
                <Toggle
                  checked={settings.keepScreenAwake}
                  onChange={(keepScreenAwake) => void updateSettings({ keepScreenAwake })}
                  ariaLabel={t('settings.workout.keepAwake')}
                />
              </div>

              <CardDivider />

              {/* Countdown lead-in */}
              <div className="px-5 py-4 space-y-2">
                <div>
                  <h3 className="text-base font-medium text-[var(--text-primary)]">
                    {t('settings.workout.leadIn')}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                    {t('settings.workout.leadInDesc')}
                  </p>
                </div>
                <Slider
                  ariaLabel={t('settings.workout.leadIn')}
                  min={0}
                  max={10}
                  step={1}
                  value={settings.countdownLeadInSeconds}
                  onChange={(countdownLeadInSeconds) =>
                    void updateSettings({ countdownLeadInSeconds })
                  }
                  valueLabel={`${localizeDigits(settings.countdownLeadInSeconds, settings.numeralStyle)} ${t('common.secondsShort')}`}
                />
              </div>

              <CardDivider />

              {/* Sound master toggle + volume */}
              <div className="px-5 py-4 space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="text-base font-medium text-[var(--text-primary)]">
                      {t('settings.workout.sound')}
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                      {t('settings.workout.soundDesc')}
                    </p>
                  </div>
                  <Toggle
                    checked={settings.soundEnabled}
                    onChange={(soundEnabled) => void updateSettings({ soundEnabled })}
                    ariaLabel={t('settings.workout.sound')}
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-xs text-[var(--text-muted)]">
                    {t('settings.workout.volume')}
                  </span>
                  <Slider
                    ariaLabel={t('settings.workout.volume')}
                    min={0}
                    max={100}
                    step={5}
                    disabled={!settings.soundEnabled}
                    value={settings.beepVolume}
                    onChange={(beepVolume) => void updateSettings({ beepVolume })}
                    valueLabel={`${localizeDigits(settings.beepVolume, settings.numeralStyle)}${t('common.percent')}`}
                  />
                </div>
              </div>

              <CardDivider />

              {/* Voice announcement language */}
              <div className="px-5 py-4 space-y-3">
                <div>
                  <h3 className="text-base font-medium text-[var(--text-primary)]">
                    {t('settings.workout.voiceLanguage')}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                    {t('settings.workout.voiceLanguageDesc')}
                  </p>
                  {!speechSupported && (
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">
                      {t('settings.workout.voiceUnavailable')}
                    </p>
                  )}
                </div>
                <SegmentedControl<VoiceLanguage>
                  ariaLabel={t('settings.workout.voiceLanguage')}
                  value={settings.voiceLanguage}
                  onChange={(voiceLanguage) => void updateSettings({ voiceLanguage })}
                  fullWidth
                  options={[
                    { value: 'fa', label: t('settings.workout.voiceFa') },
                    { value: 'en', label: t('settings.workout.voiceEn') },
                    { value: 'dual', label: t('settings.workout.voiceDual') },
                  ]}
                />
              </div>

              <CardDivider />

              {/* Haptics */}
              <div className="px-5 py-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <h3 className="text-base font-medium text-[var(--text-primary)]">
                    {t('settings.workout.haptics')}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                    {t('settings.workout.hapticsDesc')}
                  </p>
                  {!hapticsSupported && (
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">
                      {t('common.unavailable')}
                    </p>
                  )}
                </div>
                <Toggle
                  checked={settings.hapticsEnabled}
                  onChange={(hapticsEnabled) => void updateSettings({ hapticsEnabled })}
                  ariaLabel={t('settings.workout.haptics')}
                />
              </div>

              <CardDivider />

              {/* Test Cue */}
              <div className="px-5 py-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <h3 className="text-sm font-medium text-[var(--text-primary)]">
                    {t('settings.workout.testCue')}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    {t('settings.workout.testCueDesc')}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleTestCue}
                  iconStart={<Volume2 className="w-4 h-4" />}
                >
                  {t('settings.workout.testCue')}
                </Button>
              </div>
            </Card>
          </section>

          {/* 4. Component Library */}
          <section className="space-y-2.5">
            <h2 className="text-sm font-semibold text-[var(--text-secondary)] px-1">
              {t('settings.library.title')}
            </h2>
            <Card padding="none" className="overflow-hidden">
              <button
                type="button"
                onClick={() => setLibraryOpen(true)}
                className="yal-focus w-full px-5 py-4 flex items-center justify-between gap-4 text-start hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <h3 className="text-base font-medium text-[var(--text-primary)]">
                    {t('settings.library.rowTitle')}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                    {t('settings.library.rowDesc')}
                  </p>
                </div>
                <ChevronRight className="w-5 h-5 text-[var(--text-muted)] rtl-flip shrink-0" />
              </button>
            </Card>
          </section>

          {/* 5. Data, Backup, Offline Status & Factory Reset (Phase 7) */}
          <DataBackupPanel />

          {/* 6. About YAL */}
          <section className="space-y-2.5">
            <h2 className="text-sm font-semibold text-[var(--text-secondary)] px-1">
              {t('settings.about.title')}
            </h2>
            <Card padding="md" className="space-y-3">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-lg font-bold text-[var(--text-primary)]">
                  {t('brand.full')}
                </span>
                <span className="text-xs text-[var(--text-muted)]">{t('brand.former')}</span>
              </div>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                {t('brand.tagline')}
              </p>
              <CardDivider />
              <dl className="grid grid-cols-2 gap-y-2 gap-x-4 text-xs">
                <dt className="text-[var(--text-muted)]">{t('settings.about.version')}</dt>
                <dd className="text-end font-num font-medium text-[var(--text-primary)]">
                  {localizeDigits(APP_VERSION, settings.numeralStyle)}
                </dd>
                <dt className="text-[var(--text-muted)]">{t('settings.about.schema')}</dt>
                <dd className="text-end font-num font-medium text-[var(--text-primary)]">
                  {localizeDigits(BACKUP_SCHEMA_VERSION, settings.numeralStyle)}
                </dd>
              </dl>
              <p className="text-xs text-[var(--text-muted)] pt-1 leading-relaxed">
                {t('settings.about.offlineValue')}
              </p>
            </Card>
          </section>
        </div>
      </div>

      {/* Interactive Shared UI Component Library */}
      <ComponentLibraryModal open={libraryOpen} onClose={() => setLibraryOpen(false)} />
    </div>
  );
}
