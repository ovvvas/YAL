import { useEffect, useState } from 'react';
import { ArrowRightLeft, Bell, CalendarArrowUp, Trash2 } from 'lucide-react';
import { useAppSettings } from '../../../core/context/AppSettingsContext';
import { localizeDigits } from '../../../core/utils/format';
import { Button, Modal, SegmentedControl } from '../../../shared/ui';
import { ACTIVE_RECOVERY_PRESETS } from '../seedRoutines';
import type { DayType, ScheduledDay, WorkoutRoutine } from '../types';
import { RoutineIcon } from './RoutineIcons';

export interface DayDetailSheetProps {
  open: boolean;
  onClose: () => void;
  dayOfWeek: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  dateKey: string;
  dayLabel: string;
  plan: ScheduledDay;
  hasOverride: boolean;
  routines: readonly WorkoutRoutine[];
  onSaveTemplate: (day: ScheduledDay) => Promise<void>;
  onSaveOverride: (dateKey: string, day: ScheduledDay) => Promise<void>;
  onRemoveOverride: (dateKey: string) => Promise<void>;
  onMoveToNextDay: () => Promise<void>;
  onSwapWith: (targetDay: 0 | 1 | 2 | 3 | 4 | 5 | 6) => Promise<void>;
  onClearDay: () => Promise<void>;
  getDayLabel: (dow: 0 | 1 | 2 | 3 | 4 | 5 | 6) => string;
}

export function DayDetailSheet({
  open,
  onClose,
  dayOfWeek,
  dateKey,
  dayLabel,
  plan,
  hasOverride,
  routines,
  onSaveTemplate,
  onSaveOverride,
  onRemoveOverride,
  onMoveToNextDay,
  onSwapWith,
  onClearDay,
  getDayLabel,
}: DayDetailSheetProps) {
  const { settings, t } = useAppSettings();

  const [dayType, setDayType] = useState<DayType>(plan.dayType);
  const [routineIds, setRoutineIds] = useState<string[]>(plan.routineIds);
  const [activities, setActivities] = useState<string[]>(plan.activeRecoveryActivities ?? []);
  const [recoveryDuration, setRecoveryDuration] = useState(
    String(plan.recoveryDurationMin ?? 25)
  );
  const [notes, setNotes] = useState(plan.notes ?? '');
  const [reminderEnabled, setReminderEnabled] = useState(Boolean(plan.reminderTime));
  const [reminderTime, setReminderTime] = useState(plan.reminderTime ?? '18:00');
  const [saveScope, setSaveScope] = useState<'template' | 'override'>(
    hasOverride ? 'override' : 'template'
  );
  const [swapTarget, setSwapTarget] = useState<number>((dayOfWeek + 1) % 7);

  useEffect(() => {
    if (!open) return;
    setDayType(plan.dayType);
    setRoutineIds(plan.routineIds);
    setActivities(plan.activeRecoveryActivities ?? []);
    setRecoveryDuration(String(plan.recoveryDurationMin ?? 25));
    setNotes(plan.notes ?? '');
    setReminderEnabled(Boolean(plan.reminderTime));
    setReminderTime(plan.reminderTime ?? '18:00');
    setSaveScope(hasOverride ? 'override' : 'template');
    setSwapTarget((dayOfWeek + 1) % 7);
  }, [open, plan, hasOverride, dayOfWeek]);

  const toggleRoutine = (id: string) => {
    setRoutineIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleActivity = (preset: string) => {
    setActivities((prev) =>
      prev.includes(preset) ? prev.filter((x) => x !== preset) : [...prev, preset]
    );
  };

  const handleSave = async () => {
    const nextPlan: ScheduledDay = {
      dayOfWeek,
      dayType,
      routineIds: dayType === 'workout' ? routineIds : [],
      activeRecoveryActivities: dayType === 'active_recovery' ? activities : undefined,
      recoveryDurationMin:
        dayType === 'active_recovery'
          ? Math.max(5, Math.min(240, Math.round(Number(recoveryDuration) || 20)))
          : undefined,
      notes: notes.trim() || undefined,
      reminderTime: reminderEnabled && reminderTime ? reminderTime : undefined,
    };

    if (saveScope === 'override') {
      await onSaveOverride(dateKey, nextPlan);
    } else {
      await onSaveTemplate(nextPlan);
    }
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={dayLabel} maxWidthClass="sm:max-w-lg">
      <div className="space-y-4">
        <SegmentedControl<DayType>
          ariaLabel={t('schedule.dayType')}
          value={dayType}
          fullWidth
          onChange={setDayType}
          options={[
            { value: 'workout', label: t('schedule.type.workout') },
            { value: 'rest', label: t('schedule.type.rest') },
            { value: 'active_recovery', label: t('schedule.type.active_recovery') },
          ]}
        />

        {dayType === 'workout' && (
          <div className="space-y-2">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              {t('schedule.assignRoutines')}
            </span>
            {routines.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] rounded-xl bg-[var(--bg-surface-muted)] p-3">
                {t('routines.emptyShort')}
              </p>
            ) : (
              <div className="space-y-1.5 max-h-52 overflow-y-auto pe-1">
                {routines.map((rt) => {
                  const checked = routineIds.includes(rt.id);
                  return (
                    <button
                      key={rt.id}
                      type="button"
                      onClick={() => toggleRoutine(rt.id)}
                      className={`yal-focus w-full flex items-center gap-3 rounded-xl border px-3 py-2.5 text-start transition-colors cursor-pointer ${
                        checked
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-muted)]'
                      }`}
                    >
                      <span
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white shrink-0"
                        style={{ backgroundColor: rt.color }}
                      >
                        <RoutineIcon icon={rt.icon} className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                          {rt.title}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] font-num">
                          {localizeDigits(rt.estimatedDurationMin, settings.numeralStyle)}{' '}
                          {t('analytics.minUnit')}
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={checked}
                        readOnly
                        className="accent-[var(--accent)] pointer-events-none"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {dayType === 'active_recovery' && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                {t('schedule.recoveryActivities')}
              </span>
              <div className="flex flex-wrap gap-2">
                {ACTIVE_RECOVERY_PRESETS.map((preset) => {
                  const active = activities.includes(preset);
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => toggleActivity(preset)}
                      className={`yal-focus rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {t(`schedule.recovery.${preset}`)}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="block space-y-1 text-xs text-[var(--text-secondary)]">
              <span>{t('schedule.recoveryDuration')}</span>
              <input
                type="number"
                min={5}
                max={240}
                value={recoveryDuration}
                onChange={(e) => setRecoveryDuration(e.target.value)}
                className="yal-focus w-32 min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
              />
            </label>
          </div>
        )}

        {dayType === 'rest' && (
          <p className="rounded-xl bg-[var(--bg-surface-muted)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
            {t('schedule.restHint')}
          </p>
        )}

        <label className="block space-y-1 text-xs text-[var(--text-secondary)]">
          <span>{t('schedule.notes')}</span>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('schedule.notesPlaceholder')}
            className="yal-focus w-full min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)]"
          />
        </label>

        {/* Reminder toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--bg-surface-muted)] px-3.5 py-2.5">
          <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={reminderEnabled}
              onChange={(e) => setReminderEnabled(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            <Bell className="w-3.5 h-3.5" />
            <span>{t('schedule.reminder')}</span>
          </label>
          {reminderEnabled && (
            <input
              type="time"
              value={reminderTime}
              onChange={(e) => setReminderTime(e.target.value)}
              className="yal-focus min-h-[32px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs font-num text-[var(--text-primary)]"
            />
          )}
        </div>

        {/* Apply scope: Recurring template vs Single-day override */}
        <div className="space-y-2">
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            {t('schedule.applyScope')}
          </span>
          <SegmentedControl<'template' | 'override'>
            ariaLabel={t('schedule.applyScope')}
            value={saveScope}
            fullWidth
            onChange={setSaveScope}
            options={[
              { value: 'template', label: t('schedule.scopeTemplate') },
              { value: 'override', label: t('schedule.scopeOverride') },
            ]}
          />
          {hasOverride && (
            <button
              type="button"
              onClick={async () => {
                await onRemoveOverride(dateKey);
                onClose();
              }}
              className="text-xs text-[var(--accent)] hover:underline cursor-pointer"
            >
              {t('schedule.revertOverride')}
            </button>
          )}
        </div>

        {/* Rescheduling actions */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <div className="inline-flex items-center gap-1.5">
            <select
              value={swapTarget}
              onChange={(e) => setSwapTarget(Number(e.target.value))}
              aria-label={t('schedule.swapWith')}
              className="yal-focus min-h-[34px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-2 text-xs text-[var(--text-primary)] cursor-pointer"
            >
              {([0, 1, 2, 3, 4, 5, 6] as const)
                .filter((d) => d !== dayOfWeek)
                .map((d) => (
                  <option key={d} value={d}>
                    {getDayLabel(d)}
                  </option>
                ))}
            </select>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              iconStart={<ArrowRightLeft className="w-3.5 h-3.5" />}
              onClick={async () => {
                await onSwapWith(swapTarget as 0 | 1 | 2 | 3 | 4 | 5 | 6);
                onClose();
              }}
            >
              {t('schedule.swapBtn')}
            </Button>
          </div>

          {plan.dayType === 'workout' && plan.routineIds.length > 0 && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              iconStart={<CalendarArrowUp className="w-3.5 h-3.5" />}
              onClick={async () => {
                await onMoveToNextDay();
                onClose();
              }}
            >
              {t('schedule.moveNext')}
            </Button>
          )}

          <Button
            type="button"
            variant="ghost"
            size="sm"
            iconStart={<Trash2 className="w-3.5 h-3.5" />}
            onClick={async () => {
              await onClearDay();
              onClose();
            }}
          >
            {t('schedule.clearDay')}
          </Button>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="button" variant="primary" onClick={() => void handleSave()}>
            {t('common.save')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
