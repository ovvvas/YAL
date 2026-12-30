import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Play,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { isSpeechSupported } from '../../../core/audio/feedbackService';
import { useAppSettings } from '../../../core/context/AppSettingsContext';
import { cn } from '../../../core/utils/cn';
import { localizeDigits } from '../../../core/utils/format';
import {
  Button,
  Card,
  CardDivider,
  SegmentedControl,
  Toggle,
  useToast,
} from '../../../shared/ui';
import {
  estimateTotalDurationSec,
  formatTotalSecondsCompact,
  hmsToSeconds,
  splitSecondsToHms,
  type CustomIntervalBlock,
  type CustomTimerPreset,
  type IntervalBlockType,
  type TimerConfig,
} from '../engine';
import {
  deleteCustomPreset,
  loadCustomPresets,
  upsertCustomPreset,
} from '../storage/customPresetsRepository';
import { NumberStepper } from './NumberStepper';

const COUNTDOWN_PRESETS_SEC = [60, 180, 300, 600, 900, 1200, 1800];
const AMRAP_PRESETS_SEC = [300, 600, 720, 900, 1200, 1800];
const EMOM_INTERVAL_PRESETS = [60, 90, 120, 180];
const INTERVAL_RATIO_PRESETS = [
  { workSec: 30, restSec: 15 },
  { workSec: 40, restSec: 20 },
  { workSec: 45, restSec: 15 },
  { workSec: 60, restSec: 30 },
];

interface TimerConfigPanelProps {
  config: TimerConfig;
  leadInEnabled: boolean;
  leadInSec: number;
  voiceEnabled: boolean;
  onToggleLeadIn: (enabled: boolean) => void;
  onToggleVoice: (enabled: boolean) => void;
  onChange: (next: TimerConfig) => void;
  onStart: () => void;
}

export function TimerConfigPanel({
  config,
  leadInEnabled,
  leadInSec,
  voiceEnabled,
  onToggleLeadIn,
  onToggleVoice,
  onChange,
  onStart,
}: TimerConfigPanelProps) {
  const { settings, t } = useAppSettings();
  const { showToast } = useToast();
  const speechSupported = isSpeechSupported();

  const [savedPresets, setSavedPresets] = useState<CustomTimerPreset[]>([]);
  const [presetName, setPresetName] = useState('');

  useEffect(() => {
    if (config.mode !== 'custom') return;
    let active = true;
    void loadCustomPresets().then((list) => {
      if (active) setSavedPresets(list);
    });
    return () => {
      active = false;
    };
  }, [config.mode]);

  const totalSec = estimateTotalDurationSec(config);
  const canStart =
    config.mode !== 'custom'
      ? config.mode === 'countdown' || config.mode === 'amrap'
        ? config.durationSec > 0
        : true
      : config.blocks.some((b) => b.durationSec > 0);

  const handleSavePreset = async () => {
    if (config.mode !== 'custom' || config.blocks.length === 0) return;
    const trimmed = presetName.trim();
    if (!trimmed) return;
    const newPreset: CustomTimerPreset = {
      id: `preset-${Date.now()}`,
      name: trimmed,
      blocks: config.blocks.map((b) => ({ ...b })),
      createdAt: new Date().toISOString(),
    };
    const nextList = await upsertCustomPreset(newPreset);
    setSavedPresets(nextList);
    setPresetName('');
    showToast(t('timer.custom.presetSaved'), 'success');
  };

  const handleDeletePreset = async (id: string) => {
    const nextList = await deleteCustomPreset(id);
    setSavedPresets(nextList);
    showToast(t('timer.custom.presetDeleted'), 'info');
  };

  const updateCustomBlock = (index: number, patch: Partial<CustomIntervalBlock>) => {
    if (config.mode !== 'custom') return;
    const next = config.blocks.map((block, i) =>
      i === index ? { ...block, ...patch } : block
    );
    onChange({ ...config, blocks: next });
  };

  const addCustomBlock = () => {
    if (config.mode !== 'custom') return;
    const next: CustomIntervalBlock = {
      id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: `${t('timer.custom.defaultBlockLabel')} ${config.blocks.length + 1}`,
      type: 'work',
      durationSec: 30,
    };
    onChange({ ...config, blocks: [...config.blocks, next] });
  };

  const moveCustomBlock = (index: number, dir: -1 | 1) => {
    if (config.mode !== 'custom') return;
    const target = index + dir;
    if (target < 0 || target >= config.blocks.length) return;
    const copy = [...config.blocks];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    onChange({ ...config, blocks: copy });
  };

  const removeCustomBlock = (index: number) => {
    if (config.mode !== 'custom') return;
    onChange({ ...config, blocks: config.blocks.filter((_, i) => i !== index) });
  };

  return (
    <Card padding="md" className="space-y-5">
      {/* Mode description & computed total */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {t(`timer.mode.${config.mode}`)}
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
            {t(`timer.desc.${config.mode}`)}
          </p>
        </div>

        <div className="shrink-0 text-start sm:text-end">
          <p className="text-[11px] text-[var(--text-muted)]">{t('timer.field.totalDuration')}</p>
          <p className="font-num text-lg font-bold text-[var(--text-primary)]" dir="ltr">
            {totalSec === null
              ? t('timer.field.unbounded')
              : formatTotalSecondsCompact(totalSec, settings.numeralStyle)}
          </p>
        </div>
      </div>

      <CardDivider />

      {/* Countdown config */}
      {config.mode === 'countdown' && (() => {
        const hms = splitSecondsToHms(config.durationSec);
        return (
          <div className="space-y-4">
            <div className="space-y-2">
              <span className="block text-xs font-medium text-[var(--text-muted)]">
                {t('timer.field.presets')}
              </span>
              <div className="flex flex-wrap gap-2">
                {COUNTDOWN_PRESETS_SEC.map((sec) => {
                  const active = config.durationSec === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => onChange({ mode: 'countdown', durationSec: sec })}
                      className={cn(
                        'yal-focus min-h-[40px] px-3.5 rounded-[10px] border text-sm font-semibold font-num transition-colors cursor-pointer',
                        active
                          ? 'bg-[var(--accent)] text-[var(--accent-foreground)] border-transparent'
                          : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                      )}
                    >
                      {localizeDigits(sec / 60, settings.numeralStyle)}
                      {t('timer.field.unitMin')}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <NumberStepper
                label={t('timer.field.hours')}
                value={hms.hours}
                min={0}
                max={12}
                onChange={(hours) =>
                  onChange({
                    mode: 'countdown',
                    durationSec: Math.max(1, hmsToSeconds(hours, hms.minutes, hms.seconds)),
                  })
                }
              />
              <NumberStepper
                label={t('timer.field.minutes')}
                value={hms.minutes}
                min={0}
                max={59}
                onChange={(minutes) =>
                  onChange({
                    mode: 'countdown',
                    durationSec: Math.max(1, hmsToSeconds(hms.hours, minutes, hms.seconds)),
                  })
                }
              />
              <NumberStepper
                label={t('timer.field.seconds')}
                value={hms.seconds}
                min={0}
                max={59}
                step={5}
                onChange={(seconds) =>
                  onChange({
                    mode: 'countdown',
                    durationSec: Math.max(1, hmsToSeconds(hms.hours, hms.minutes, seconds)),
                  })
                }
              />
            </div>
          </div>
        );
      })()}

      {/* For Time config */}
      {config.mode === 'for-time' && (() => {
        const capEnabled = config.timeCapSec !== null && config.timeCapSec > 0;
        const capSec = config.timeCapSec ?? 600;
        const hms = splitSecondsToHms(capSec);
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm font-medium text-[var(--text-primary)]">
                {t('timer.field.enableTimeCap')}
              </span>
              <Toggle
                checked={capEnabled}
                ariaLabel={t('timer.field.enableTimeCap')}
                onChange={(enabled) =>
                  onChange({
                    mode: 'for-time',
                    timeCapSec: enabled ? capSec : null,
                  })
                }
              />
            </div>

            {capEnabled && (
              <div className="grid grid-cols-2 gap-3">
                <NumberStepper
                  label={t('timer.field.minutes')}
                  value={hms.hours * 60 + hms.minutes}
                  min={0}
                  max={180}
                  onChange={(mins) =>
                    onChange({
                      mode: 'for-time',
                      timeCapSec: Math.max(10, mins * 60 + hms.seconds),
                    })
                  }
                />
                <NumberStepper
                  label={t('timer.field.seconds')}
                  value={hms.seconds}
                  min={0}
                  max={55}
                  step={5}
                  onChange={(secs) =>
                    onChange({
                      mode: 'for-time',
                      timeCapSec: Math.max(10, (hms.hours * 60 + hms.minutes) * 60 + secs),
                    })
                  }
                />
              </div>
            )}
          </div>
        );
      })()}

      {/* AMRAP config */}
      {config.mode === 'amrap' && (() => {
        const mins = Math.floor(config.durationSec / 60);
        const secs = config.durationSec % 60;
        return (
          <div className="space-y-4">
            <div className="space-y-2">
              <span className="block text-xs font-medium text-[var(--text-muted)]">
                {t('timer.field.presets')}
              </span>
              <div className="flex flex-wrap gap-2">
                {AMRAP_PRESETS_SEC.map((sec) => {
                  const active = config.durationSec === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => onChange({ mode: 'amrap', durationSec: sec })}
                      className={cn(
                        'yal-focus min-h-[40px] px-3.5 rounded-[10px] border text-sm font-semibold font-num transition-colors cursor-pointer',
                        active
                          ? 'bg-[var(--accent)] text-[var(--accent-foreground)] border-transparent'
                          : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                      )}
                    >
                      {localizeDigits(sec / 60, settings.numeralStyle)}
                      {t('timer.field.unitMin')}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <NumberStepper
                label={t('timer.field.minutes')}
                value={mins}
                min={0}
                max={120}
                onChange={(m) =>
                  onChange({ mode: 'amrap', durationSec: Math.max(15, m * 60 + secs) })
                }
              />
              <NumberStepper
                label={t('timer.field.seconds')}
                value={secs}
                min={0}
                max={55}
                step={5}
                onChange={(s) =>
                  onChange({ mode: 'amrap', durationSec: Math.max(15, mins * 60 + s) })
                }
              />
            </div>
          </div>
        );
      })()}

      {/* EMOM config */}
      {config.mode === 'emom' && (
        <div className="space-y-4">
          <div className="space-y-2">
            <span className="block text-xs font-medium text-[var(--text-muted)]">
              {t('timer.field.intervalLength')}
            </span>
            <div className="flex flex-wrap gap-2">
              {EMOM_INTERVAL_PRESETS.map((sec) => {
                const active = config.intervalSec === sec;
                const label = sec === 60 ? 'EMOM' : sec === 90 ? 'E90S' : `E${sec / 60}MOM`;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onChange({ ...config, intervalSec: sec })}
                    className={cn(
                      'yal-focus min-h-[40px] px-3.5 rounded-[10px] border text-sm font-semibold transition-colors cursor-pointer',
                      active
                        ? 'bg-[var(--accent)] text-[var(--accent-foreground)] border-transparent'
                        : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <NumberStepper
              label={t('timer.field.intervalLength')}
              value={config.intervalSec}
              min={15}
              max={600}
              step={15}
              unit={t('timer.field.unitSec')}
              onChange={(intervalSec) => onChange({ ...config, intervalSec })}
            />
            <NumberStepper
              label={t('timer.field.rounds')}
              value={config.rounds}
              min={1}
              max={60}
              onChange={(rounds) => onChange({ ...config, rounds })}
            />
          </div>
        </div>
      )}

      {/* Tabata config */}
      {config.mode === 'tabata' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <NumberStepper
              label={t('timer.field.workSec')}
              value={config.workSec}
              min={5}
              max={300}
              step={5}
              unit={t('timer.field.unitSec')}
              onChange={(workSec) => onChange({ ...config, workSec })}
            />
            <NumberStepper
              label={t('timer.field.restSec')}
              value={config.restSec}
              min={0}
              max={300}
              step={5}
              unit={t('timer.field.unitSec')}
              onChange={(restSec) => onChange({ ...config, restSec })}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <NumberStepper
              label={t('timer.field.rounds')}
              value={config.rounds}
              min={1}
              max={30}
              onChange={(rounds) => onChange({ ...config, rounds })}
            />
            <NumberStepper
              label={t('timer.field.sets')}
              value={config.sets}
              min={1}
              max={10}
              onChange={(sets) => onChange({ ...config, sets })}
            />
            {config.sets > 1 && (
              <div className="col-span-2 sm:col-span-1">
                <NumberStepper
                  label={t('timer.field.restBetweenSets')}
                  value={config.restBetweenSetsSec}
                  min={0}
                  max={300}
                  step={10}
                  unit={t('timer.field.unitSec')}
                  onChange={(restBetweenSetsSec) => onChange({ ...config, restBetweenSetsSec })}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Customizable Interval config */}
      {config.mode === 'interval' && (
        <div className="space-y-4">
          <div className="space-y-2">
            <span className="block text-xs font-medium text-[var(--text-muted)]">
              {t('timer.field.presets')}
            </span>
            <div className="flex flex-wrap gap-2">
              {INTERVAL_RATIO_PRESETS.map((preset) => {
                const active =
                  config.workSec === preset.workSec && config.restSec === preset.restSec;
                return (
                  <button
                    key={`${preset.workSec}-${preset.restSec}`}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...config,
                        workSec: preset.workSec,
                        restSec: preset.restSec,
                      })
                    }
                    className={cn(
                      'yal-focus min-h-[40px] px-3.5 rounded-[10px] border text-sm font-semibold font-num transition-colors cursor-pointer',
                      active
                        ? 'bg-[var(--accent)] text-[var(--accent-foreground)] border-transparent'
                        : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                    )}
                    dir="ltr"
                  >
                    {localizeDigits(preset.workSec, settings.numeralStyle)}/
                    {localizeDigits(preset.restSec, settings.numeralStyle)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <NumberStepper
              label={t('timer.field.workSec')}
              value={config.workSec}
              min={5}
              max={600}
              step={5}
              unit={t('timer.field.unitSec')}
              onChange={(workSec) => onChange({ ...config, workSec })}
            />
            <NumberStepper
              label={t('timer.field.restSec')}
              value={config.restSec}
              min={0}
              max={600}
              step={5}
              unit={t('timer.field.unitSec')}
              onChange={(restSec) => onChange({ ...config, restSec })}
            />
            <NumberStepper
              label={t('timer.field.sets')}
              value={config.sets}
              min={1}
              max={60}
              onChange={(sets) => onChange({ ...config, sets })}
            />
          </div>

          <p className="text-xs text-[var(--text-muted)]">
            {config.restSec > 0 && config.sets > 1
              ? t('timer.interval.preview', {
                  sets: localizeDigits(config.sets, settings.numeralStyle),
                  work: localizeDigits(config.workSec, settings.numeralStyle),
                  rests: localizeDigits(config.sets - 1, settings.numeralStyle),
                  rest: localizeDigits(config.restSec, settings.numeralStyle),
                })
              : t('timer.interval.previewNoRest', {
                  sets: localizeDigits(config.sets, settings.numeralStyle),
                  work: localizeDigits(config.workSec, settings.numeralStyle),
                })}
          </p>
        </div>
      )}

      {/* Custom interval builder */}
      {config.mode === 'custom' && (
        <div className="space-y-5">
          {/* Sequence editor */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-[var(--text-muted)]">
                {t('timer.custom.blocks')}
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={addCustomBlock}
                iconStart={<Plus className="w-4 h-4" />}
              >
                {t('timer.custom.addBlock')}
              </Button>
            </div>

            {config.blocks.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-4 text-center rounded-[12px] border border-dashed border-[var(--border-subtle)]">
                {t('timer.custom.emptyBlocks')}
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] overflow-hidden">
                {config.blocks.map((block, index) => (
                  <div
                    key={block.id}
                    className="p-3 flex flex-col gap-2.5 bg-[var(--bg-surface)]"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-num text-xs font-semibold text-[var(--text-muted)] w-5 text-center shrink-0">
                        {localizeDigits(index + 1, settings.numeralStyle)}
                      </span>
                      <input
                        type="text"
                        value={block.label}
                        onChange={(e) => updateCustomBlock(index, { label: e.target.value })}
                        placeholder={t('timer.custom.blockLabel')}
                        className="yal-focus flex-1 min-w-0 min-h-[38px] px-3 rounded-[9px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-sm text-[var(--text-primary)]"
                      />
                      <button
                        type="button"
                        onClick={() => moveCustomBlock(index, -1)}
                        disabled={index === 0}
                        aria-label={t('timer.custom.moveUp')}
                        className="yal-focus min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-[9px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-30 cursor-pointer shrink-0"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveCustomBlock(index, 1)}
                        disabled={index === config.blocks.length - 1}
                        aria-label={t('timer.custom.moveDown')}
                        className="yal-focus min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-[9px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-30 cursor-pointer shrink-0"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeCustomBlock(index)}
                        aria-label={t('timer.custom.removeBlock')}
                        className="yal-focus min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-[9px] text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 ps-7">
                      <SegmentedControl<IntervalBlockType>
                        ariaLabel={t('timer.custom.blockType')}
                        value={block.type}
                        onChange={(type) => updateCustomBlock(index, { type })}
                        options={[
                          { value: 'prep', label: t('timer.phase.prep') },
                          { value: 'work', label: t('timer.phase.work') },
                          { value: 'rest', label: t('timer.phase.rest') },
                        ]}
                      />
                      <div className="flex items-center gap-2 sm:ms-auto">
                        <input
                          type="number"
                          min={5}
                          max={3600}
                          step={5}
                          dir="ltr"
                          aria-label={t('timer.custom.blockDuration')}
                          value={block.durationSec}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val)) {
                              updateCustomBlock(index, {
                                durationSec: Math.max(1, Math.min(3600, Math.round(val))),
                              });
                            }
                          }}
                          className="yal-focus w-24 min-h-[38px] px-3 rounded-[9px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] font-num text-sm font-semibold text-[var(--text-primary)] text-center"
                        />
                        <span className="text-xs text-[var(--text-muted)] shrink-0">
                          {t('timer.field.unitSec')}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Save & Load presets */}
          <div className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]">
            <span className="block text-xs font-medium text-[var(--text-muted)]">
              {t('timer.custom.presetsTitle')}
            </span>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder={t('timer.custom.defaultPresetPlaceholder')}
                className="yal-focus flex-1 min-w-0 min-h-[42px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-sm text-[var(--text-primary)]"
              />
              <Button
                variant="secondary"
                size="sm"
                disabled={!presetName.trim() || config.blocks.length === 0}
                onClick={() => void handleSavePreset()}
                iconStart={<Save className="w-4 h-4" />}
              >
                {t('timer.custom.savePreset')}
              </Button>
            </div>

            {savedPresets.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">{t('timer.custom.noPresets')}</p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] rounded-[12px] border border-[var(--border-subtle)]">
                {savedPresets.map((preset) => {
                  const presetSec = preset.blocks.reduce((sum, b) => sum + b.durationSec, 0);
                  return (
                    <div
                      key={preset.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                          {preset.name}
                        </p>
                        <p className="text-xs text-[var(--text-muted)] font-num" dir="ltr">
                          {formatTotalSecondsCompact(presetSec, settings.numeralStyle)} ·{' '}
                          {localizeDigits(preset.blocks.length, settings.numeralStyle)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            onChange({
                              mode: 'custom',
                              name: preset.name,
                              blocks: preset.blocks.map((b) => ({ ...b })),
                            })
                          }
                        >
                          {t('timer.custom.loadPreset')}
                        </Button>
                        <button
                          type="button"
                          onClick={() => void handleDeletePreset(preset.id)}
                          aria-label={t('timer.custom.deletePreset')}
                          className="yal-focus min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-[9px] text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Lead-in & voice announcement controls */}
      <div className="pt-3 border-t border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="flex items-center justify-between gap-3 rounded-[12px] bg-[var(--bg-surface-muted)] px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              {t('timer.field.leadIn')}
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              {leadInEnabled
                ? `${localizeDigits(leadInSec, settings.numeralStyle)} ${t('common.secondsShort')}`
                : t('timer.field.leadInInstant')}
            </p>
          </div>
          <Toggle
            checked={leadInEnabled}
            ariaLabel={t('timer.field.leadIn')}
            onChange={onToggleLeadIn}
          />
        </div>

        {speechSupported && (
          <div className="flex items-center justify-between gap-3 rounded-[12px] bg-[var(--bg-surface-muted)] px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {t('timer.field.voiceAnnouncements')}
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                {voiceEnabled ? t('timer.hud.voiceOn') : t('timer.hud.voiceOff')}
              </p>
            </div>
            <Toggle
              checked={voiceEnabled}
              ariaLabel={t('timer.field.voiceAnnouncements')}
              onChange={onToggleVoice}
            />
          </div>
        )}
      </div>

      {/* Primary start bar */}
      <div className="pt-1 flex justify-end">
        <Button
          variant="primary"
          size="lg"
          disabled={!canStart}
          onClick={onStart}
          iconStart={<Play className="w-5 h-5" />}
          className="w-full sm:w-auto sm:min-w-[180px]"
        >
          {t('timer.action.start')}
        </Button>
      </div>
    </Card>
  );
}
