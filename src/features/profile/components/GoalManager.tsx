import { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Pause, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { useAppSettings } from '../../../core/context/AppSettingsContext';
import { localizeDigits } from '../../../core/utils/format';
import { Button, Card, Modal } from '../../../shared/ui';
import { MUSCLE_GROUPS, type Exercise, type MuscleGroup } from '../../exercises/types';
import { formatCalendarDate } from '../analytics';
import { GoalProgressRing } from './AnalyticsCharts';
import {
  GoalType,
  type GoalDirection,
  type GoalProgressSnapshot,
  type GoalUnit,
  type TypedGoal,
} from '../types';

export interface GoalManagerProps {
  snapshots: readonly GoalProgressSnapshot[];
  exercises: readonly Exercise[];
  onSave: (goal: TypedGoal) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const GOAL_TYPES: readonly GoalType[] = [
  GoalType.BODY_WEIGHT,
  GoalType.BODY_BMI,
  GoalType.STRENGTH_1RM,
  GoalType.WEEKLY_FREQUENCY,
  GoalType.TRAINING_VOLUME,
  GoalType.CARDIO_DURATION,
  GoalType.CONSISTENCY_STREAK,
];

function defaultUnitForType(type: GoalType, isImperial: boolean): GoalUnit {
  switch (type) {
    case GoalType.BODY_WEIGHT:
    case GoalType.STRENGTH_1RM:
      return isImperial ? 'lbs' : 'kg';
    case GoalType.BODY_BMI:
      return 'bmi';
    case GoalType.WEEKLY_FREQUENCY:
      return 'workouts/week';
    case GoalType.TRAINING_VOLUME:
      return isImperial ? 'lbs/week' : 'kg/week';
    case GoalType.CARDIO_DURATION:
      return 'min/week';
    case GoalType.CONSISTENCY_STREAK:
      return 'weeks';
  }
}

function unitsForType(type: GoalType): GoalUnit[] {
  switch (type) {
    case GoalType.BODY_WEIGHT:
    case GoalType.STRENGTH_1RM:
      return ['kg', 'lbs'];
    case GoalType.BODY_BMI:
      return ['bmi'];
    case GoalType.WEEKLY_FREQUENCY:
      return ['workouts/week'];
    case GoalType.TRAINING_VOLUME:
      return ['kg/week', 'lbs/week'];
    case GoalType.CARDIO_DURATION:
      return ['min/week'];
    case GoalType.CONSISTENCY_STREAK:
      return ['weeks', 'days'];
  }
}

export function GoalManager({ snapshots, exercises, onSave, onDelete }: GoalManagerProps) {
  const { settings, t } = useAppSettings();
  const isImperial = settings.unitSystem === 'imperial';

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TypedGoal | null>(null);
  const [type, setType] = useState<GoalType>(GoalType.BODY_WEIGHT);
  const [label, setLabel] = useState('');
  const [unit, setUnit] = useState<GoalUnit>(defaultUnitForType(GoalType.BODY_WEIGHT, isImperial));
  const [direction, setDirection] = useState<GoalDirection>('lose');
  const [exerciseId, setExerciseId] = useState('');
  const [muscleGroup, setMuscleGroup] = useState<MuscleGroup | ''>('');
  const [baseline, setBaseline] = useState('80');
  const [target, setTarget] = useState('75');
  const [targetDate, setTargetDate] = useState('');
  const [timeframeLabel, setTimeframeLabel] = useState('');

  const strengthExercises = useMemo(
    () => exercises.filter((e) => e.category === 'strength' || e.category === 'gymnastics'),
    [exercises]
  );

  const openCreate = () => {
    setEditing(null);
    const initialType = GoalType.BODY_WEIGHT;
    setType(initialType);
    setLabel('');
    setUnit(defaultUnitForType(initialType, isImperial));
    setDirection('lose');
    setExerciseId(strengthExercises[0]?.id ?? '');
    setMuscleGroup('');
    setBaseline('');
    setTarget('');
    setTargetDate('');
    setTimeframeLabel('');
    setModalOpen(true);
  };

  const openEdit = (goal: TypedGoal) => {
    setEditing(goal);
    setType(goal.type);
    setLabel(goal.label);
    setUnit(goal.unit);
    setDirection(goal.direction ?? 'lose');
    setExerciseId(goal.exerciseId ?? '');
    setMuscleGroup(goal.muscleGroup ?? '');
    setBaseline(String(goal.baselineValue));
    setTarget(String(goal.targetValue));
    setTargetDate(goal.targetDate ?? '');
    setTimeframeLabel(goal.timeframeLabel ?? '');
    setModalOpen(true);
  };

  const handleTypeChange = (nextType: GoalType) => {
    setType(nextType);
    setUnit(defaultUnitForType(nextType, isImperial));
    if (nextType === GoalType.STRENGTH_1RM && !exerciseId && strengthExercises[0]) {
      setExerciseId(strengthExercises[0].id);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetNum = Number(target);
    if (!Number.isFinite(targetNum) || targetNum <= 0) return;
    const baselineNum = baseline.trim() ? Number(baseline) : 0;
    const selectedEx = exercises.find((ex) => ex.id === exerciseId);
    const now = new Date().toISOString();

    const nextGoal: TypedGoal = {
      id: editing?.id ?? `goal-${Date.now()}`,
      type,
      label: label.trim() || t(`goals.type.${type}`),
      unit,
      direction:
        type === GoalType.BODY_WEIGHT || type === GoalType.BODY_BMI ? direction : undefined,
      exerciseId: type === GoalType.STRENGTH_1RM ? exerciseId || undefined : undefined,
      exerciseName:
        type === GoalType.STRENGTH_1RM && selectedEx ? selectedEx.name : editing?.exerciseName,
      muscleGroup:
        type === GoalType.TRAINING_VOLUME && muscleGroup ? muscleGroup : undefined,
      baselineValue: Number.isFinite(baselineNum) && baselineNum >= 0 ? baselineNum : 0,
      currentValue: editing?.currentValue ?? (Number.isFinite(baselineNum) ? baselineNum : 0),
      targetValue: targetNum,
      targetDate: targetDate || undefined,
      timeframeLabel: timeframeLabel.trim() || undefined,
      status: editing?.status ?? 'active',
      createdAt: editing?.createdAt ?? now,
      updatedAt: now,
    };

    await onSave(nextGoal);
    setModalOpen(false);
  };

  const handleTogglePause = async (goal: TypedGoal) => {
    await onSave({
      ...goal,
      status: goal.status === 'paused' ? 'active' : 'paused',
    });
  };

  const statusBadge = (status: GoalProgressSnapshot['computedStatus']) => {
    const classes =
      status === 'completed'
        ? 'bg-emerald-500/15 text-emerald-500'
        : status === 'overdue'
          ? 'bg-amber-500/15 text-amber-500'
          : status === 'paused'
            ? 'bg-[var(--bg-surface-muted)] text-[var(--text-muted)]'
            : 'bg-[var(--accent)]/15 text-[var(--accent)]';
    return (
      <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${classes}`}>
        {t(`goals.status.${status}`)}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">{t('goals.title')}</h2>
          <p className="text-xs text-[var(--text-muted)]">{t('goals.subtitle')}</p>
        </div>
        <Button variant="primary" size="md" iconStart={<Plus className="w-4 h-4" />} onClick={openCreate}>
          {t('goals.addBtn')}
        </Button>
      </div>

      {snapshots.length === 0 ? (
        <Card className="py-10 text-center space-y-3">
          <p className="text-sm text-[var(--text-muted)]">{t('goals.empty')}</p>
          <Button variant="secondary" iconStart={<Plus className="w-4 h-4" />} onClick={openCreate}>
            {t('goals.addBtn')}
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {snapshots.map((snap) => {
            const { goal, currentValue, progressPct, computedStatus, estimatedWeeksRemaining, hasData } = snap;
            const ringTone =
              computedStatus === 'completed'
                ? 'success'
                : computedStatus === 'overdue'
                  ? 'warning'
                  : computedStatus === 'paused'
                    ? 'muted'
                    : 'accent';
            const unitLabel = t(`goals.unit.${goal.unit}`);

            return (
              <Card key={goal.id} className="space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {goal.label}
                      </span>
                      {statusBadge(computedStatus)}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] flex flex-wrap items-center gap-1.5">
                      <span>{t(`goals.type.${goal.type}`)}</span>
                      {goal.direction && (
                        <>
                          <span>·</span>
                          <span>{t(`goals.dir.${goal.direction}`)}</span>
                        </>
                      )}
                      {goal.exerciseName && (
                        <>
                          <span>·</span>
                          <span>{goal.exerciseName[settings.language]}</span>
                        </>
                      )}
                      {goal.muscleGroup && (
                        <>
                          <span>·</span>
                          <span>{t(`muscle.${goal.muscleGroup}`)}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <GoalProgressRing percent={progressPct} tone={ringTone} />
                </div>

                {/* Baseline -> Current -> Target */}
                <div className="grid grid-cols-3 gap-2 rounded-xl bg-[var(--bg-surface-muted)] px-3 py-2.5 text-center">
                  <div>
                    <div className="text-[10px] text-[var(--text-muted)]">{t('goals.baseline')}</div>
                    <div className="font-num text-xs font-semibold text-[var(--text-secondary)]">
                      {localizeDigits(goal.baselineValue, settings.numeralStyle)} {unitLabel}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[var(--text-muted)]">{t('goals.current')}</div>
                    <div className="font-num text-xs font-bold text-[var(--text-primary)]">
                      {hasData ? `${localizeDigits(currentValue, settings.numeralStyle)} ${unitLabel}` : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[var(--text-muted)]">{t('goals.target')}</div>
                    <div className="font-num text-xs font-semibold text-[var(--accent)]">
                      {localizeDigits(goal.targetValue, settings.numeralStyle)} {unitLabel}
                    </div>
                  </div>
                </div>

                {/* Linear progress bar */}
                <div className="h-1.5 w-full rounded-full bg-[var(--bg-surface-muted)] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      computedStatus === 'completed'
                        ? 'bg-emerald-500'
                        : computedStatus === 'overdue'
                          ? 'bg-amber-500'
                          : 'bg-[var(--accent)]'
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                  <div className="flex flex-wrap items-center gap-2">
                    {goal.targetDate && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {formatCalendarDate(goal.targetDate, settings.language, settings.numeralStyle)}
                      </span>
                    )}
                    {!goal.targetDate && goal.timeframeLabel && <span>{goal.timeframeLabel}</span>}
                    {computedStatus === 'active' && estimatedWeeksRemaining !== null && estimatedWeeksRemaining > 0 && (
                      <span className="text-[var(--accent)] font-medium">
                        {t('goals.etaWeeks').replace(
                          '{w}',
                          localizeDigits(estimatedWeeksRemaining, settings.numeralStyle)
                        )}
                      </span>
                    )}
                    {computedStatus === 'completed' && (
                      <span className="inline-flex items-center gap-1 text-emerald-500 font-medium">
                        <CheckCircle2 className="w-3 h-3" />
                        {t('goals.reached')}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleTogglePause(goal)}
                      aria-label={goal.status === 'paused' ? t('goals.resume') : t('goals.pause')}
                      className="yal-focus min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
                    >
                      {goal.status === 'paused' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(goal)}
                      aria-label={t('profile.edit')}
                      className="yal-focus min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDelete(goal.id)}
                      aria-label={t('profile.delete')}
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
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t('goals.editTitle') : t('goals.createTitle')}
        maxWidthClass="sm:max-w-lg"
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs text-[var(--text-secondary)]">
              <span>{t('goals.typeLabel')}</span>
              <select
                value={type}
                onChange={(e) => handleTypeChange(e.target.value as GoalType)}
                className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)] cursor-pointer"
              >
                {GOAL_TYPES.map((gt) => (
                  <option key={gt} value={gt}>
                    {t(`goals.type.${gt}`)}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs text-[var(--text-secondary)]">
              <span>{t('goals.unitLabel')}</span>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as GoalUnit)}
                className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)] cursor-pointer"
              >
                {unitsForType(type).map((u) => (
                  <option key={u} value={u}>
                    {t(`goals.unit.${u}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1 text-xs text-[var(--text-secondary)]">
            <span>{t('goals.labelField')}</span>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={t(`goals.type.${type}`)}
              className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)]"
            />
          </label>

          {(type === GoalType.BODY_WEIGHT || type === GoalType.BODY_BMI) && (
            <label className="block space-y-1 text-xs text-[var(--text-secondary)]">
              <span>{t('goals.directionLabel')}</span>
              <select
                value={direction}
                onChange={(e) => setDirection(e.target.value as GoalDirection)}
                className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)] cursor-pointer"
              >
                <option value="lose">{t('goals.dir.lose')}</option>
                <option value="gain">{t('goals.dir.gain')}</option>
                <option value="maintain">{t('goals.dir.maintain')}</option>
              </select>
            </label>
          )}

          {type === GoalType.STRENGTH_1RM && (
            <label className="block space-y-1 text-xs text-[var(--text-secondary)]">
              <span>{t('goals.exerciseLabel')}</span>
              <select
                value={exerciseId}
                onChange={(e) => setExerciseId(e.target.value)}
                className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)] cursor-pointer"
              >
                {exercises.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name[settings.language]}
                  </option>
                ))}
              </select>
            </label>
          )}

          {type === GoalType.TRAINING_VOLUME && (
            <label className="block space-y-1 text-xs text-[var(--text-secondary)]">
              <span>{t('goals.muscleLabel')}</span>
              <select
                value={muscleGroup}
                onChange={(e) => setMuscleGroup(e.target.value as MuscleGroup | '')}
                className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)] cursor-pointer"
              >
                <option value="">{t('analytics.allMuscles')}</option>
                {MUSCLE_GROUPS.map((m) => (
                  <option key={m} value={m}>
                    {t(`muscle.${m}`)}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-xs text-[var(--text-secondary)]">
              <span>{t('goals.baseline')}</span>
              <input
                type="number"
                step="0.1"
                min={0}
                value={baseline}
                onChange={(e) => setBaseline(e.target.value)}
                className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
              />
            </label>
            <label className="space-y-1 text-xs text-[var(--text-secondary)]">
              <span>{t('goals.target')}</span>
              <input
                type="number"
                step="0.1"
                min={0.1}
                required
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs text-[var(--text-secondary)]">
              <span>{t('goals.targetDateLabel')}</span>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
              />
            </label>
            <label className="space-y-1 text-xs text-[var(--text-secondary)]">
              <span>{t('goals.timeframeLabel')}</span>
              <input
                type="text"
                value={timeframeLabel}
                onChange={(e) => setTimeframeLabel(e.target.value)}
                placeholder={t('goals.timeframePlaceholder')}
                className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)]"
              />
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" variant="primary">
              {t('common.save')}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
