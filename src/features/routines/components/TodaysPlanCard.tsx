import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Leaf, Moon, Play } from 'lucide-react';
import { useAppSettings } from '../../../core/context/AppSettingsContext';
import { eventBus } from '../../../core/events/eventBus';
import { localizeDigits } from '../../../core/utils/format';
import { Button, Card } from '../../../shared/ui';
import { loadAllExercises } from '../../exercises/exerciseService';
import type { Exercise } from '../../exercises/types';
import { toLocalDateKey } from '../../profile/analytics';
import { loadRoutines, loadSchedules } from '../routineRepository';
import { getEffectiveDayPlan, getRoutineMuscleGroups } from '../routineUtils';
import type { WeeklySchedule, WorkoutRoutine } from '../types';
import { RoutineIcon } from './RoutineIcons';

export interface TodaysPlanCardProps {
  onStartRoutine: (routineId: string) => void;
  onOpenSchedule: () => void;
}

export function TodaysPlanCard({ onStartRoutine, onOpenSchedule }: TodaysPlanCardProps) {
  const { settings, t } = useAppSettings();
  const defaultWeekStart = settings.language === 'fa' ? 6 : 1;

  const [routines, setRoutines] = useState<WorkoutRoutine[]>([]);
  const [schedules, setSchedules] = useState<WeeklySchedule[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);

  const loadAll = useCallback(async () => {
    const [r, s, ex] = await Promise.all([
      loadRoutines(),
      loadSchedules(defaultWeekStart),
      loadAllExercises(),
    ]);
    setRoutines(r);
    setSchedules(s);
    setExercises(ex);
  }, [defaultWeekStart]);

  useEffect(() => {
    void loadAll();
    const unsubs = [
      eventBus.on('routines:updated', () => void loadAll()),
      eventBus.on('storage:imported', () => void loadAll()),
    ];
    return () => unsubs.forEach((u) => u());
  }, [loadAll]);

  const exercisesById = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises]
  );

  const activeSchedule = schedules.find((s) => s.isActive) ?? schedules[0];
  if (!activeSchedule) return null;

  const todayKey = toLocalDateKey(new Date());
  const plan = getEffectiveDayPlan(activeSchedule, todayKey);
  const assignedRoutines = plan.routineIds
    .map((id) => routines.find((r) => r.id === id))
    .filter((r): r is WorkoutRoutine => Boolean(r));

  const primaryRoutine = assignedRoutines[0];
  const totalDuration = assignedRoutines.reduce((sum, r) => sum + r.estimatedDurationMin, 0);
  const muscleGroups = primaryRoutine
    ? getRoutineMuscleGroups(primaryRoutine, exercisesById).slice(0, 4)
    : [];

  return (
    <Card
      className={`space-y-3 ${
        plan.dayType === 'active_recovery'
          ? 'border-emerald-500/35 bg-emerald-500/5'
          : plan.dayType === 'rest'
            ? 'bg-[var(--bg-surface-muted)]/60'
            : ''
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-muted)]">
          <CalendarDays className="w-4 h-4 text-[var(--accent)]" />
          <span>{t('schedule.todaysPlanTitle')}</span>
          <span>·</span>
          <span>{t(`schedule.day.${plan.dayOfWeek}`)}</span>
        </div>

        <Button variant="ghost" size="sm" onClick={onOpenSchedule}>
          {t('schedule.openPlanner')}
        </Button>
      </div>

      {plan.dayType === 'workout' && primaryRoutine ? (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <span
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-white shrink-0"
              style={{ backgroundColor: primaryRoutine.color }}
            >
              <RoutineIcon icon={primaryRoutine.icon} className="w-5 h-5" />
            </span>
            <div className="min-w-0 space-y-1">
              <div className="text-base font-bold text-[var(--text-primary)] truncate">
                {assignedRoutines.map((r) => r.title).join(' + ')}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                <span className="font-num font-medium text-[var(--text-secondary)]">
                  ~{localizeDigits(totalDuration, settings.numeralStyle)} {t('analytics.minUnit')}
                </span>
                {muscleGroups.map((m) => (
                  <span
                    key={m}
                    className="rounded-md bg-[var(--bg-surface-muted)] px-1.5 py-0.5 text-[10px]"
                  >
                    {t(`muscle.${m}`)}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <Button
            variant="primary"
            iconStart={<Play className="w-4 h-4" />}
            onClick={() => onStartRoutine(primaryRoutine.id)}
          >
            {t('schedule.startWorkout')}
          </Button>
        </div>
      ) : plan.dayType === 'active_recovery' ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0">
              <Leaf className="w-5 h-5" />
            </span>
            <div className="space-y-1">
              <div className="text-base font-bold text-[var(--text-primary)]">
                {t('schedule.type.active_recovery')}
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                {plan.recoveryDurationMin
                  ? `${localizeDigits(plan.recoveryDurationMin, settings.numeralStyle)} ${t('analytics.minUnit')} · `
                  : ''}
                {plan.activeRecoveryActivities?.length
                  ? plan.activeRecoveryActivities
                      .map((a) => t(`schedule.recovery.${a as 'light_walking'}`))
                      .join(', ')
                  : t('schedule.recoveryHint')}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-surface-muted)] text-[var(--text-muted)] shrink-0">
            <Moon className="w-5 h-5" />
          </span>
          <div>
            <div className="text-base font-bold text-[var(--text-primary)]">
              {t('schedule.type.rest')}
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              {plan.notes || t('schedule.restHint')}
            </p>
          </div>
        </div>
      )}
    </Card>
  );
}
