import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Leaf,
  Moon,
  Play,
  Plus,
} from 'lucide-react';
import { useAppSettings } from '../../../core/context/AppSettingsContext';
import { localizeDigits } from '../../../core/utils/format';
import { Card, SegmentedControl, useToast } from '../../../shared/ui';
import { toLocalDateKey } from '../../profile/analytics';
import {
  getDateKeyForWeekDay,
  getEffectiveDayPlan,
  getOrderedWeekDays,
  hasSevenConsecutiveWorkoutDays,
  moveDayWorkoutToNext,
  swapScheduledDays,
} from '../routineUtils';
import type { ScheduledDay, WeekStartDay, WeeklySchedule, WorkoutRoutine } from '../types';
import { DayDetailSheet } from './DayDetailSheet';
import { RoutineIcon } from './RoutineIcons';

export interface WeeklySchedulePlannerProps {
  schedule: WeeklySchedule;
  routines: readonly WorkoutRoutine[];
  onSaveSchedule: (next: WeeklySchedule) => Promise<void>;
  onStartRoutine: (routine: WorkoutRoutine) => void;
}

export function WeeklySchedulePlanner({
  schedule,
  routines,
  onSaveSchedule,
  onStartRoutine,
}: WeeklySchedulePlannerProps) {
  const { settings, t } = useAppSettings();
  const { showToast } = useToast();

  const [selectedDay, setSelectedDay] = useState<0 | 1 | 2 | 3 | 4 | 5 | 6 | null>(null);
  const [dragRoutineId, setDragRoutineId] = useState<string | null>(null);
  const [dropDay, setDropDay] = useState<number | null>(null);

  const todayKey = useMemo(() => toLocalDateKey(new Date()), []);
  const routinesById = useMemo(() => new Map(routines.map((r) => [r.id, r])), [routines]);
  const orderedDays = useMemo(() => getOrderedWeekDays(schedule.weekStartDay), [schedule.weekStartDay]);
  const showRecoveryWarning = useMemo(() => hasSevenConsecutiveWorkoutDays(schedule), [schedule]);

  const getDayLabel = (dow: 0 | 1 | 2 | 3 | 4 | 5 | 6) => t(`schedule.day.${dow}`);

  const handleWeekStartChange = async (nextStart: WeekStartDay) => {
    await onSaveSchedule({ ...schedule, weekStartDay: nextStart });
  };

  const handleSaveTemplate = async (day: ScheduledDay) => {
    await onSaveSchedule({
      ...schedule,
      days: schedule.days.map((d) => (d.dayOfWeek === day.dayOfWeek ? day : d)),
    });
    showToast(t('schedule.savedToast'), 'success');
  };

  const handleSaveOverride = async (dateKey: string, day: ScheduledDay) => {
    await onSaveSchedule({
      ...schedule,
      overrides: { ...(schedule.overrides ?? {}), [dateKey]: day },
    });
    showToast(t('schedule.overrideSavedToast'), 'success');
  };

  const handleRemoveOverride = async (dateKey: string) => {
    const nextOverrides = { ...(schedule.overrides ?? {}) };
    delete nextOverrides[dateKey];
    await onSaveSchedule({ ...schedule, overrides: nextOverrides });
    showToast(t('schedule.overrideRevertedToast'), 'info');
  };

  const handleDropRoutineOnDay = async (dow: 0 | 1 | 2 | 3 | 4 | 5 | 6, routineId: string) => {
    const current = schedule.days.find((d) => d.dayOfWeek === dow) ?? {
      dayOfWeek: dow,
      dayType: 'rest' as const,
      routineIds: [],
    };
    const nextIds = current.routineIds.includes(routineId)
      ? current.routineIds
      : [...current.routineIds, routineId];
    await handleSaveTemplate({
      ...current,
      dayType: 'workout',
      routineIds: nextIds,
    });
  };

  const handleClearDayWithUndo = async (dow: 0 | 1 | 2 | 3 | 4 | 5 | 6) => {
    const prevSchedule = schedule;
    await onSaveSchedule({
      ...schedule,
      days: schedule.days.map((d) =>
        d.dayOfWeek === dow
          ? { dayOfWeek: dow, dayType: 'rest', routineIds: [], notes: '' }
          : d
      ),
    });
    showToast(t('schedule.dayClearedToast'), 'info', 5000, {
      label: t('routines.undo'),
      onClick: () => {
        void onSaveSchedule(prevSchedule);
      },
    });
  };

  const activeDayDateKey =
    selectedDay !== null
      ? getDateKeyForWeekDay(selectedDay, schedule.weekStartDay)
      : todayKey;
  const activeDayPlan =
    selectedDay !== null
      ? getEffectiveDayPlan(schedule, activeDayDateKey)
      : null;

  return (
    <div className="space-y-4">
      {/* Week start selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">{schedule.name}</h2>
          <p className="text-xs text-[var(--text-muted)]">{t('schedule.subtitle')}</p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-[var(--text-muted)]">{t('schedule.weekStart')}:</span>
          <SegmentedControl<StringWeekStart>
            ariaLabel={t('schedule.weekStart')}
            value={String(schedule.weekStartDay) as StringWeekStart}
            onChange={(val) => void handleWeekStartChange(Number(val) as WeekStartDay)}
            options={[
              { value: '6', label: t('schedule.startSat') },
              { value: '0', label: t('schedule.startSun') },
              { value: '1', label: t('schedule.startMon') },
            ]}
          />
        </div>
      </div>

      {/* Gentle non-blocking warning for 7 consecutive workout days */}
      {showRecoveryWarning && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-300"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{t('schedule.sevenDayWarning')}</span>
        </div>
      )}

      {/* Draggable routine chips for quick desktop drag-and-drop */}
      {routines.length > 0 && (
        <div className="hidden md:flex flex-wrap items-center gap-2 rounded-xl bg-[var(--bg-surface-muted)] px-3.5 py-2.5">
          <span className="text-[11px] font-medium text-[var(--text-muted)] me-1">
            {t('schedule.dragHint')}
          </span>
          {routines.map((rt) => (
            <div
              key={rt.id}
              draggable
              onDragStart={() => setDragRoutineId(rt.id)}
              onDragEnd={() => {
                setDragRoutineId(null);
                setDropDay(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] cursor-grab active:cursor-grabbing"
            >
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: rt.color }}
              />
              <span className="truncate max-w-[160px]">{rt.title}</span>
            </div>
          ))}
        </div>
      )}

      {/* 7-Day Planner Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
        {orderedDays.map((dow) => {
          const dk = getDateKeyForWeekDay(dow, schedule.weekStartDay);
          const plan = getEffectiveDayPlan(schedule, dk);
          const isToday = dk === todayKey;
          const isOverride = Boolean(schedule.overrides?.[dk]);
          const assignedRoutines = plan.routineIds
            .map((id) => routinesById.get(id))
            .filter((r): r is WorkoutRoutine => Boolean(r));
          const isDropTarget = dropDay === dow;

          return (
            <div
              key={dow}
              onDragOver={(e) => {
                if (!dragRoutineId) return;
                e.preventDefault();
                setDropDay(dow);
              }}
              onDragLeave={() => setDropDay(null)}
              onDrop={(e) => {
                e.preventDefault();
                if (dragRoutineId) {
                  void handleDropRoutineOnDay(dow, dragRoutineId);
                }
                setDragRoutineId(null);
                setDropDay(null);
              }}
              className="flex"
            >
              <Card
                padding="sm"
                className={`w-full flex flex-col justify-between gap-3 transition-colors cursor-pointer ${
                  isDropTarget
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : isToday
                      ? 'border-[var(--accent)]'
                      : plan.dayType === 'rest'
                        ? 'bg-[var(--bg-surface-muted)]/60'
                        : plan.dayType === 'active_recovery'
                          ? 'border-emerald-500/35 bg-emerald-500/5'
                          : ''
                }`}
                onClick={() => setSelectedDay(dow)}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-xs font-bold ${
                        isToday ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {getDayLabel(dow)}
                    </span>
                    <div className="flex items-center gap-1">
                      {isToday && (
                        <span className="rounded bg-[var(--accent)] px-1.5 py-0.5 text-[9px] font-bold text-white">
                          {t('schedule.todayBadge')}
                        </span>
                      )}
                      {isOverride && (
                        <span
                          title={t('schedule.scopeOverride')}
                          className="h-2 w-2 rounded-full bg-amber-500"
                        />
                      )}
                    </div>
                  </div>

                  {plan.dayType === 'workout' && (
                    <div className="space-y-1.5">
                      {assignedRoutines.length === 0 ? (
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {t('schedule.tapToAssign')}
                        </p>
                      ) : (
                        assignedRoutines.map((rt) => (
                          <div
                            key={rt.id}
                            className="rounded-lg p-2 space-y-1 border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                            style={{ borderInlineStartWidth: 3, borderInlineStartColor: rt.color }}
                          >
                            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-primary)]">
                              <RoutineIcon icon={rt.icon} className="w-3 h-3 shrink-0" />
                              <span className="line-clamp-2 leading-tight">{rt.title}</span>
                            </div>
                            <div className="text-[10px] text-[var(--text-muted)] font-num">
                              {localizeDigits(rt.estimatedDurationMin, settings.numeralStyle)}{' '}
                              {t('analytics.minUnit')}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {plan.dayType === 'rest' && (
                    <div className="flex flex-col items-start gap-1 text-[var(--text-muted)] pt-1">
                      <span className="inline-flex items-center gap-1 text-xs font-medium">
                        <Moon className="w-3.5 h-3.5" />
                        {t('schedule.type.rest')}
                      </span>
                      {plan.notes && (
                        <p className="text-[10px] line-clamp-2 leading-snug">{plan.notes}</p>
                      )}
                    </div>
                  )}

                  {plan.dayType === 'active_recovery' && (
                    <div className="flex flex-col items-start gap-1 text-emerald-700 dark:text-emerald-400 pt-1">
                      <span className="inline-flex items-center gap-1 text-xs font-medium">
                        <Leaf className="w-3.5 h-3.5" />
                        {t('schedule.type.active_recovery')}
                      </span>
                      {plan.recoveryDurationMin && (
                        <span className="text-[10px] font-num">
                          {localizeDigits(plan.recoveryDurationMin, settings.numeralStyle)}{' '}
                          {t('analytics.minUnit')}
                        </span>
                      )}
                      {plan.activeRecoveryActivities && plan.activeRecoveryActivities.length > 0 && (
                        <p className="text-[10px] line-clamp-2 text-[var(--text-muted)] leading-snug">
                          {plan.activeRecoveryActivities
                            .map((a) => t(`schedule.recovery.${a as 'light_walking'}`))
                            .join(', ')}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-1 pt-1 border-t border-[var(--border-subtle)]/60">
                  {plan.reminderTime ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-num text-[var(--text-muted)]">
                      <Bell className="w-3 h-3" />
                      {localizeDigits(plan.reminderTime, settings.numeralStyle)}
                    </span>
                  ) : (
                    <span className="inline-flex items-center text-[10px] text-[var(--text-muted)]">
                      <Plus className="w-3 h-3" />
                    </span>
                  )}

                  {plan.dayType === 'workout' && assignedRoutines[0] && (
                    <button
                      type="button"
                      aria-label={t('schedule.startWorkout')}
                      onClick={(e) => {
                        e.stopPropagation();
                        onStartRoutine(assignedRoutines[0]);
                      }}
                      className="yal-focus inline-flex h-6 w-6 items-center justify-center rounded-md bg-[var(--accent)] text-white hover:opacity-90 cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </Card>
            </div>
          );
        })}
      </div>

      {/* Edit Day Sheet */}
      {selectedDay !== null && activeDayPlan && (
        <DayDetailSheet
          open={true}
          onClose={() => setSelectedDay(null)}
          dayOfWeek={selectedDay}
          dateKey={activeDayDateKey}
          dayLabel={getDayLabel(selectedDay)}
          plan={activeDayPlan}
          hasOverride={Boolean(schedule.overrides?.[activeDayDateKey])}
          routines={routines}
          onSaveTemplate={handleSaveTemplate}
          onSaveOverride={handleSaveOverride}
          onRemoveOverride={handleRemoveOverride}
          onMoveToNextDay={async () => {
            await onSaveSchedule(moveDayWorkoutToNext(schedule, selectedDay));
            showToast(t('schedule.movedToast'), 'success');
          }}
          onSwapWith={async (target) => {
            await onSaveSchedule(swapScheduledDays(schedule, selectedDay, target));
            showToast(t('schedule.swappedToast'), 'success');
          }}
          onClearDay={() => handleClearDayWithUndo(selectedDay)}
          getDayLabel={getDayLabel}
        />
      )}
    </div>
  );
}

type StringWeekStart = '0' | '1' | '6';
