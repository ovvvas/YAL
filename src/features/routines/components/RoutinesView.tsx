import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Copy, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { useAppSettings } from '../../../core/context/AppSettingsContext';
import { eventBus } from '../../../core/events/eventBus';
import { localizeDigits } from '../../../core/utils/format';
import { Button, Card, SegmentedControl, useToast } from '../../../shared/ui';
import type { Exercise } from '../../exercises/types';
import {
  deleteRoutineWithCascade,
  duplicateRoutine,
  loadRoutines,
  loadSchedules,
  restoreRoutineSnapshot,
  saveSchedule,
  upsertRoutine,
} from '../routineRepository';
import { getRoutineMuscleGroups } from '../routineUtils';
import { createSeedSchedule } from '../seedRoutines';
import type { WeeklySchedule, WorkoutRoutine } from '../types';
import { RoutineBuilderModal } from './RoutineBuilderModal';
import { RoutineIcon } from './RoutineIcons';
import { WeeklySchedulePlanner } from './WeeklySchedulePlanner';

export interface RoutinesViewProps {
  initialSubTab?: 'list' | 'schedule';
  exercises: readonly Exercise[];
  exercisesById: Map<string, Exercise>;
  onStartRoutine: (routine: WorkoutRoutine) => void;
}

export function RoutinesView({
  initialSubTab = 'list',
  exercises,
  exercisesById,
  onStartRoutine,
}: RoutinesViewProps) {
  const { settings, t } = useAppSettings();
  const { showToast } = useToast();

  const [subTab, setSubTab] = useState<'list' | 'schedule'>(initialSubTab);
  const [routines, setRoutines] = useState<WorkoutRoutine[]>([]);
  const [schedules, setSchedules] = useState<WeeklySchedule[]>([]);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<WorkoutRoutine | null>(null);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const defaultWeekStart = settings.language === 'fa' ? 6 : 1;

  const refreshAll = useCallback(async () => {
    const [r, s] = await Promise.all([loadRoutines(), loadSchedules(defaultWeekStart)]);
    setRoutines(r);
    setSchedules(s);
  }, [defaultWeekStart]);

  useEffect(() => {
    void refreshAll();
    return eventBus.on('routines:updated', () => void refreshAll());
  }, [refreshAll]);

  const activeSchedule = useMemo(
    () => schedules.find((s) => s.isActive) ?? schedules[0] ?? createSeedSchedule(defaultWeekStart),
    [schedules, defaultWeekStart]
  );

  const handleSaveRoutine = async (routine: WorkoutRoutine) => {
    await upsertRoutine(routine);
    showToast(routine.isDraft ? t('routines.draftSavedToast') : t('routines.savedToast'), 'success');
  };

  const handleDuplicate = async (id: string) => {
    await duplicateRoutine(id);
    showToast(t('routines.duplicatedToast'), 'success');
  };

  const handleDelete = async (id: string) => {
    const res = await deleteRoutineWithCascade(id);
    if (!res.deletedRoutine) return;
    const { deletedRoutine, previousSchedules } = res;
    showToast(t('routines.deletedToast'), 'info', 5500, {
      label: t('routines.undo'),
      onClick: () => {
        void restoreRoutineSnapshot(deletedRoutine, previousSchedules);
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl<'list' | 'schedule'>
          ariaLabel={t('routines.title')}
          value={subTab}
          onChange={setSubTab}
          options={[
            { value: 'list', label: t('routines.subTabList') },
            { value: 'schedule', label: t('routines.subTabSchedule') },
          ]}
        />

        <Button
          variant="primary"
          size="sm"
          iconStart={<Plus className="w-4 h-4" />}
          onClick={() => {
            setEditingRoutine(null);
            setBuilderOpen(true);
          }}
        >
          {t('routines.createBtn')}
        </Button>
      </div>

      {subTab === 'list' ? (
        routines.length === 0 ? (
          <Card className="py-12 text-center space-y-3">
            <CalendarDays className="w-8 h-8 mx-auto text-[var(--text-muted)]" />
            <p className="text-sm text-[var(--text-muted)]">{t('routines.emptyList')}</p>
            <Button
              variant="primary"
              iconStart={<Plus className="w-4 h-4" />}
              onClick={() => {
                setEditingRoutine(null);
                setBuilderOpen(true);
              }}
            >
              {t('routines.createFirstCta')}
            </Button>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {routines.map((rt) => {
              const muscles = getRoutineMuscleGroups(rt, exercisesById).slice(0, 4);
              const scheduledDaysCount = activeSchedule.days.filter(
                (d) => d.dayType === 'workout' && d.routineIds.includes(rt.id)
              ).length;

              return (
                <Card key={rt.id} className="flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-white shrink-0"
                          style={{ backgroundColor: rt.color }}
                        >
                          <RoutineIcon icon={rt.icon} className="w-5 h-5" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-[var(--text-primary)] truncate">
                            {rt.title}
                          </h3>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                            <span>{t(`routines.goal.${rt.goal}`)}</span>
                            <span>·</span>
                            <span>{t(`exercise.diff.${rt.difficulty}`)}</span>
                            {rt.isDraft && (
                              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                                {t('routines.draftBadge')}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {rt.description && (
                      <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                        {rt.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)] font-num">
                      <span>
                        {localizeDigits(rt.exercises.length, settings.numeralStyle)}{' '}
                        {t('routines.exercisesUnit')}
                      </span>
                      <span>·</span>
                      <span>
                        {localizeDigits(rt.estimatedDurationMin, settings.numeralStyle)}{' '}
                        {t('analytics.minUnit')}
                      </span>
                      {scheduledDaysCount > 0 && (
                        <>
                          <span>·</span>
                          <span className="text-[var(--accent)] font-medium">
                            {t('routines.scheduledCount').replace(
                              '{n}',
                              localizeDigits(scheduledDaysCount, settings.numeralStyle)
                            )}
                          </span>
                        </>
                      )}
                    </div>

                    {muscles.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {muscles.map((m) => (
                          <span
                            key={m}
                            className="rounded-md bg-[var(--bg-surface-muted)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]"
                          >
                            {t(`muscle.${m}`)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
                    <Button
                      variant="primary"
                      size="sm"
                      iconStart={<Play className="w-3.5 h-3.5" />}
                      onClick={() => onStartRoutine(rt)}
                    >
                      {t('schedule.startWorkout')}
                    </Button>

                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        aria-label={t('profile.edit')}
                        onClick={() => {
                          setEditingRoutine(rt);
                          setBuilderOpen(true);
                        }}
                        className="yal-focus min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={t('routines.duplicate')}
                        onClick={() => void handleDuplicate(rt.id)}
                        className="yal-focus min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={t('profile.delete')}
                        onClick={() => void handleDelete(rt.id)}
                        className="yal-focus min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )
      ) : (
        <WeeklySchedulePlanner
          schedule={activeSchedule}
          routines={routines}
          onSaveSchedule={async (next) => {
            await saveSchedule(next);
          }}
          onStartRoutine={onStartRoutine}
        />
      )}

      <RoutineBuilderModal
        open={builderOpen}
        onClose={() => setBuilderOpen(false)}
        initialRoutine={editingRoutine}
        exercises={exercises}
        onSave={handleSaveRoutine}
      />
    </div>
  );
}
