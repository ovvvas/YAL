import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  CheckCircle2,
  Download,
  RotateCcw,
  Trash2,
  Undo2,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAppSettings } from '../../../core/context/AppSettingsContext';
import { eventBus } from '../../../core/events/eventBus';
import { formatBytes, localizeDigits } from '../../../core/utils/format';
import {
  Button,
  Card,
  CardDivider,
  Modal,
  SegmentedControl,
  useToast,
} from '../../../shared/ui';
import {
  buildPortableBackup,
  factoryResetAllData,
  getStorageBreakdown,
  hasRollbackSnapshot,
  restorePortableBackup,
  restoreRollbackSnapshot,
  validateAndMigrateBackup,
} from '../backupService';
import type {
  BackupValidationResult,
  RestoreMode,
  StorageBreakdown,
} from '../types';
import { useOnlineStatus } from '../useOnlineStatus';
import { PWAInstallButton } from './PWAInstallButton';

export function DataBackupPanel() {
  const {
    settings,
    storageDriver,
    t,
    refreshStorageStats,
    resetAllSettings,
  } = useAppSettings();
  const { showToast } = useToast();
  const isOnline = useOnlineStatus();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [breakdown, setBreakdown] = useState<StorageBreakdown>({
    settingsBytes: 0,
    workoutsBytes: 0,
    routinesBytes: 0,
    challengesBytes: 0,
    customExercisesBytes: 0,
    profileBytes: 0,
    totalBytes: 0,
  });
  const [canRollback, setCanRollback] = useState(false);

  // Import preview modal
  const [pendingImport, setPendingImport] = useState<
    Extract<BackupValidationResult, { ok: true }> | null
  >(null);
  const [restoreMode, setRestoreMode] = useState<RestoreMode>('merge');

  // Settings reset & Factory double-confirmation modals
  const [resetSettingsOpen, setResetSettingsOpen] = useState(false);
  const [factoryStep, setFactoryStep] = useState<0 | 1 | 2>(0);

  const loadMeta = useCallback(async () => {
    const [b, rb] = await Promise.all([getStorageBreakdown(), hasRollbackSnapshot()]);
    setBreakdown(b);
    setCanRollback(rb);
  }, []);

  useEffect(() => {
    void loadMeta();
    const unsubs = [
      eventBus.on('storage:imported', () => void loadMeta()),
      eventBus.on('settings:updated', () => void loadMeta()),
      eventBus.on('workout:logged', () => void loadMeta()),
      eventBus.on('challenge:completed', () => void loadMeta()),
      eventBus.on('timer:logged', () => void loadMeta()),
      eventBus.on('profile:updated', () => void loadMeta()),
      eventBus.on('exercises:updated', () => void loadMeta()),
      eventBus.on('routines:updated', () => void loadMeta()),
    ];
    return () => unsubs.forEach((u) => u());
  }, [loadMeta]);

  const driverLabel =
    storageDriver === 'indexeddb'
      ? t('settings.data.driverIdb')
      : storageDriver === 'localstorage'
        ? t('settings.data.driverLs')
        : t('settings.data.driverMem');

  const handleExport = async () => {
    setBusy(true);
    try {
      const backup = await buildPortableBackup();
      const json = JSON.stringify(backup, null, 2);
      const filename = `yal-backup-${new Date().toISOString().slice(0, 10)}.json`;
      const blob = new Blob([json], { type: 'application/json' });

      // Attempt native Web Share sheet when file sharing is supported
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.canShare === 'function' &&
        typeof File !== 'undefined'
      ) {
        const file = new File([blob], filename, { type: 'application/json' });
        if (navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({ files: [file], title: filename });
            showToast(t('sync.exportSuccess'), 'success');
            return;
          } catch {
            // Fall through to standard anchor download if user cancelled share sheet
          }
        }
      }

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      showToast(t('sync.exportSuccess'), 'success');
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const raw = await file.text();
      const result = await validateAndMigrateBackup(raw);
      if (!result.ok) {
        showToast(t(`sync.err.${result.errorCode}`), 'error');
        return;
      }
      setRestoreMode('merge');
      setPendingImport(result);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingImport) return;
    setBusy(true);
    try {
      const { importedRecords } = await restorePortableBackup(pendingImport.backup, restoreMode);
      setPendingImport(null);
      await refreshStorageStats();
      await loadMeta();
      showToast(
        t('sync.restoredToast', {
          count: localizeDigits(importedRecords, settings.numeralStyle),
        }),
        'success'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRollback = async () => {
    setBusy(true);
    try {
      const ok = await restoreRollbackSnapshot();
      if (ok) {
        await refreshStorageStats();
        await loadMeta();
        showToast(t('sync.rollbackDone'), 'success');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResetSettings = async () => {
    await resetAllSettings();
    setResetSettingsOpen(false);
    showToast(t('settings.data.resetToast'), 'info');
  };

  const handleFactoryReset = async () => {
    setBusy(true);
    try {
      await factoryResetAllData();
      await resetAllSettings();
      await refreshStorageStats();
      await loadMeta();
      setFactoryStep(0);
      showToast(t('sync.factoryDone'), 'info');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="space-y-2.5">
        <h2 className="text-sm font-semibold text-[var(--text-secondary)] px-1">
          {t('settings.data.title')}
        </h2>
        <Card padding="none" className="overflow-hidden">
          {/* Subtle offline/online status */}
          <div className="px-5 py-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {t('sync.statusLabel')}
              </p>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {t('sync.providerLocal')}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] shrink-0">
              {isOnline ? (
                <Wifi className="w-4 h-4 text-[var(--success)]" />
              ) : (
                <WifiOff className="w-4 h-4 text-[var(--accent)]" />
              )}
              <span>{isOnline ? t('sync.online') : t('sync.offline')}</span>
            </span>
          </div>

          <CardDivider />

          {/* In-app PWA install prompt (hidden when standalone) */}
          <PWAInstallButton />

          {/* Storage usage breakdown */}
          <div className="px-5 py-4 space-y-2.5 border-t border-[var(--border-subtle)]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  {t('sync.breakdownTitle')}
                </p>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  {t('settings.data.driver')}: {driverLabel}
                </p>
              </div>
              <span className="font-num text-sm font-bold text-[var(--text-primary)]">
                {formatBytes(breakdown.totalBytes, settings.numeralStyle, settings.language)}
              </span>
            </div>

            <dl className="grid grid-cols-1 gap-1.5 text-xs pt-1">
              {(
                [
                  ['sync.cat.settings', breakdown.settingsBytes],
                  ['sync.cat.workouts', breakdown.workoutsBytes],
                  ['sync.cat.routines', breakdown.routinesBytes],
                  ['sync.cat.challenges', breakdown.challengesBytes],
                  ['sync.cat.exercises', breakdown.customExercisesBytes],
                  ['sync.cat.profile', breakdown.profileBytes],
                ] as const
              ).map(([labelKey, bytes]) => (
                <div key={labelKey} className="flex items-center justify-between gap-2">
                  <dt className="text-[var(--text-muted)]">{t(labelKey)}</dt>
                  <dd className="font-num text-[var(--text-secondary)]">
                    {formatBytes(bytes, settings.numeralStyle, settings.language)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <CardDivider />

          {/* Export / Import */}
          <div className="px-5 py-4 space-y-3">
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => void handleExport()}
                iconStart={<Download className="w-4 h-4" />}
              >
                {t('sync.exportShare')}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                iconStart={<Upload className="w-4 h-4" />}
              >
                {t('sync.importTitle')}
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={(e) => void handleFileChange(e)}
                className="sr-only"
              />
            </div>

            {canRollback && (
              <div className="pt-1 flex items-center justify-between gap-3 text-xs">
                <span className="text-[var(--text-muted)]">{t('sync.rollbackAvailable')}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => void handleRollback()}
                  iconStart={<Undo2 className="w-3.5 h-3.5" />}
                >
                  {t('sync.rollbackAction')}
                </Button>
              </div>
            )}
          </div>

          <CardDivider />

          {/* Reset settings only */}
          <div className="px-5 py-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h3 className="text-sm font-medium text-[var(--text-primary)]">
                {t('settings.data.reset')}
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {t('settings.data.resetDesc')}
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setResetSettingsOpen(true)}
              iconStart={<RotateCcw className="w-4 h-4" />}
            >
              {t('common.reset')}
            </Button>
          </div>

          <CardDivider />

          {/* Factory reset (double confirmation) */}
          <div className="px-5 py-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h3 className="text-sm font-medium text-[var(--danger)]">
                {t('sync.factoryTitle')}
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {t('sync.factoryDesc')}
              </p>
            </div>
            <Button
              variant="danger"
              size="sm"
              onClick={() => setFactoryStep(1)}
              iconStart={<Trash2 className="w-4 h-4" />}
            >
              {t('sync.factoryBtn')}
            </Button>
          </div>
        </Card>
      </section>

      {/* Restore Preview Modal */}
      <Modal
        open={!!pendingImport}
        onClose={() => setPendingImport(null)}
        title={t('sync.importPreviewTitle')}
        maxWidthClass="sm:max-w-md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPendingImport(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant={restoreMode === 'replace' ? 'danger' : 'primary'}
              disabled={busy}
              onClick={() => void handleConfirmRestore()}
            >
              {t('sync.applyRestore')}
            </Button>
          </>
        }
      >
        {pendingImport && (
          <div className="space-y-4">
            {pendingImport.migrated && (
              <p className="text-xs text-[var(--accent)] font-medium">
                {t('sync.importMigrated', {
                  from: localizeDigits(pendingImport.sourceSchemaVersion, settings.numeralStyle),
                  to: localizeDigits(pendingImport.backup.schemaVersion, settings.numeralStyle),
                })}
              </p>
            )}
            <div className="flex items-center gap-1.5 text-xs text-[var(--success)]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{t('sync.importChecksumOk')}</span>
            </div>

            <dl className="grid grid-cols-2 gap-2 text-xs">
              {(
                [
                  ['sync.count.workouts', pendingImport.counts.workoutHistory],
                  ['sync.count.routines', pendingImport.counts.routines],
                  ['sync.count.schedules', pendingImport.counts.schedules],
                  ['sync.count.challenges', pendingImport.counts.challengeHistory],
                  ['sync.count.exercises', pendingImport.counts.customExercises],
                  ['sync.count.weights', pendingImport.counts.weightLogs],
                  ['sync.count.goals', pendingImport.counts.typedGoals],
                  ['sync.count.strength', pendingImport.counts.strengthLogs],
                  ['sync.count.timers', pendingImport.counts.timerLogs],
                  ['sync.count.presets', pendingImport.counts.timerPresets],
                  ['sync.count.favorites', pendingImport.counts.favoriteWods],
                  ['sync.count.gtg', pendingImport.counts.activeGrooveSessions],
                ] as const
              ).map(([labelKey, count]) => (
                <div
                  key={labelKey}
                  className="rounded-lg bg-[var(--bg-surface-muted)] px-3 py-2 flex items-center justify-between"
                >
                  <dt className="text-[var(--text-muted)]">{t(labelKey)}</dt>
                  <dd className="font-num font-bold text-[var(--text-primary)]">
                    {localizeDigits(count, settings.numeralStyle)}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="space-y-2">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                {t('sync.modeLabel')}
              </span>
              <SegmentedControl<RestoreMode>
                ariaLabel={t('sync.modeLabel')}
                value={restoreMode}
                fullWidth
                onChange={setRestoreMode}
                options={[
                  { value: 'merge', label: t('sync.mode.merge') },
                  { value: 'replace', label: t('sync.mode.replace') },
                ]}
              />
              {restoreMode === 'replace' && (
                <p className="text-xs text-[var(--text-muted)]">{t('sync.replaceNote')}</p>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Reset Settings Confirmation */}
      <Modal
        open={resetSettingsOpen}
        onClose={() => setResetSettingsOpen(false)}
        title={t('settings.data.resetModalTitle')}
        maxWidthClass="sm:max-w-sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setResetSettingsOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" onClick={() => void handleResetSettings()}>
              {t('common.reset')}
            </Button>
          </>
        }
      >
        <p className="leading-relaxed">{t('settings.data.resetModalBody')}</p>
      </Modal>

      {/* Factory Reset Step 1 */}
      <Modal
        open={factoryStep === 1}
        onClose={() => setFactoryStep(0)}
        title={t('sync.factoryStep1Title')}
        maxWidthClass="sm:max-w-sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setFactoryStep(0)}>
              {t('common.cancel')}
            </Button>
            <Button variant="secondary" onClick={() => void handleExport()}>
              {t('sync.exportShare')}
            </Button>
            <Button variant="danger" onClick={() => setFactoryStep(2)}>
              {t('sync.factoryStep1Confirm')}
            </Button>
          </>
        }
      >
        <p className="leading-relaxed">{t('sync.factoryStep1Body')}</p>
      </Modal>

      {/* Factory Reset Step 2 (Final) */}
      <Modal
        open={factoryStep === 2}
        onClose={() => setFactoryStep(0)}
        title={t('sync.factoryStep2Title')}
        maxWidthClass="sm:max-w-sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setFactoryStep(0)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => void handleFactoryReset()}
            >
              {t('sync.factoryStep2Confirm')}
            </Button>
          </>
        }
      >
        <p className="leading-relaxed">{t('sync.factoryStep2Body')}</p>
      </Modal>
    </>
  );
}
