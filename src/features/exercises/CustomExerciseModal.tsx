import { useEffect, useState } from 'react';
import { useAppSettings } from '../../core/context/AppSettingsContext';
import { cn } from '../../core/utils/cn';
import { Button, Modal, SegmentedControl, useToast } from '../../shared/ui';
import { CORE_EQUIPMENT } from '../equipment/catalog';
import type { EquipmentId } from '../equipment/types';
import {
  EXERCISE_CATEGORIES,
  EXERCISE_DIFFICULTIES,
  MUSCLE_GROUPS,
  TRACKING_TYPES,
  type Exercise,
  type ExerciseCategory,
  type ExerciseDifficulty,
  type ExerciseTrackingType,
  type MuscleGroup,
} from './types';

interface CustomExerciseModalProps {
  open: boolean;
  editing: Exercise | null;
  onClose: () => void;
  onSave: (exercise: Exercise) => Promise<void>;
}

export function CustomExerciseModal({
  open,
  editing,
  onClose,
  onSave,
}: CustomExerciseModalProps) {
  const { settings, t } = useAppSettings();
  const { showToast } = useToast();
  const lang = settings.language;

  const [nameEn, setNameEn] = useState('');
  const [nameFa, setNameFa] = useState('');
  const [descEn, setDescEn] = useState('');
  const [descFa, setDescFa] = useState('');
  const [category, setCategory] = useState<ExerciseCategory>('strength');
  const [difficulty, setDifficulty] = useState<ExerciseDifficulty>('intermediate');
  const [trackingType, setTrackingType] = useState<ExerciseTrackingType>('reps');
  const [primaryMuscles, setPrimaryMuscles] = useState<MuscleGroup[]>(['full-body']);
  const [secondaryMuscles, setSecondaryMuscles] = useState<MuscleGroup[]>([]);
  const [equipmentRequired, setEquipmentRequired] = useState<EquipmentId[]>([]);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setNameEn(editing.name.en);
      setNameFa(editing.name.fa);
      setDescEn(editing.description.en);
      setDescFa(editing.description.fa);
      setCategory(editing.category);
      setDifficulty(editing.difficulty);
      setTrackingType(editing.trackingType);
      setPrimaryMuscles(editing.primaryMuscles);
      setSecondaryMuscles(editing.secondaryMuscles);
      setEquipmentRequired(editing.equipmentRequired);
    } else {
      setNameEn('');
      setNameFa('');
      setDescEn('');
      setDescFa('');
      setCategory('strength');
      setDifficulty('intermediate');
      setTrackingType('reps');
      setPrimaryMuscles(['full-body']);
      setSecondaryMuscles([]);
      setEquipmentRequired([]);
    }
  }, [open, editing]);

  const toggleMuscle = (
    list: MuscleGroup[],
    setter: (next: MuscleGroup[]) => void,
    muscle: MuscleGroup
  ) => {
    setter(list.includes(muscle) ? list.filter((m) => m !== muscle) : [...list, muscle]);
  };

  const toggleEquipment = (id: EquipmentId) => {
    setEquipmentRequired((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async () => {
    const cleanEn = nameEn.trim();
    const cleanFa = nameFa.trim();
    if ((!cleanEn && !cleanFa) || primaryMuscles.length === 0) {
      showToast(t('exercise.form.validationError'), 'error');
      return;
    }

    const exercise: Exercise = {
      id: editing?.id ?? `custom-${Date.now()}`,
      name: {
        en: cleanEn || cleanFa,
        fa: cleanFa || cleanEn,
      },
      description: {
        en: descEn.trim() || descFa.trim(),
        fa: descFa.trim() || descEn.trim(),
      },
      category,
      difficulty,
      primaryMuscles,
      secondaryMuscles: secondaryMuscles.filter((m) => !primaryMuscles.includes(m)),
      equipmentRequired,
      trackingType,
      isCustom: true,
      tags:
        trackingType === 'time'
          ? Array.from(new Set([...(editing?.tags ?? []).filter((tag) => tag !== 'dynamic'), 'isometric']))
          : (editing?.tags ?? []).filter((tag) => tag !== 'isometric'),
    };

    await onSave(exercise);
    showToast(t('exercise.form.savedToast'), 'success');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? t('exercise.editCustom') : t('exercise.newCustom')}
      maxWidthClass="sm:max-w-2xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" onClick={() => void handleSubmit()}>
            {t('exercise.form.save')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[var(--text-muted)]">
              {t('exercise.form.nameEn')}
            </label>
            <input
              type="text"
              dir="ltr"
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              className="yal-focus w-full min-h-[42px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-sm text-[var(--text-primary)]"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[var(--text-muted)]">
              {t('exercise.form.nameFa')}
            </label>
            <input
              type="text"
              dir="rtl"
              value={nameFa}
              onChange={(e) => setNameFa(e.target.value)}
              className="yal-focus w-full min-h-[42px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-sm text-[var(--text-primary)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[var(--text-muted)]">
              {t('exercise.form.descEn')}
            </label>
            <textarea
              dir="ltr"
              rows={2}
              value={descEn}
              onChange={(e) => setDescEn(e.target.value)}
              className="yal-focus w-full px-3 py-2 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-sm text-[var(--text-primary)] resize-none"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[var(--text-muted)]">
              {t('exercise.form.descFa')}
            </label>
            <textarea
              dir="rtl"
              rows={2}
              value={descFa}
              onChange={(e) => setDescFa(e.target.value)}
              className="yal-focus w-full px-3 py-2 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-sm text-[var(--text-primary)] resize-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[var(--text-muted)]">
              {t('exercise.form.category')}
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ExerciseCategory)}
              className="yal-focus w-full min-h-[42px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-sm text-[var(--text-primary)]"
            >
              {EXERCISE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(`exercise.cat.${c}`)}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[var(--text-muted)]">
              {t('exercise.form.tracking')}
            </label>
            <select
              value={trackingType}
              onChange={(e) => setTrackingType(e.target.value as ExerciseTrackingType)}
              className="yal-focus w-full min-h-[42px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-sm text-[var(--text-primary)]"
            >
              {TRACKING_TYPES.map((tr) => (
                <option key={tr} value={tr}>
                  {t(`exercise.track.${tr}`)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-[var(--text-muted)]">
            {t('exercise.form.difficulty')}
          </span>
          <SegmentedControl<ExerciseDifficulty>
            ariaLabel={t('exercise.form.difficulty')}
            value={difficulty}
            onChange={setDifficulty}
            fullWidth
            options={EXERCISE_DIFFICULTIES.map((d) => ({
              value: d,
              label: t(`exercise.diff.${d}`),
            }))}
          />
        </div>

        {/* Primary muscles */}
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-[var(--text-muted)]">
            {t('exercise.form.primaryMuscles')}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {MUSCLE_GROUPS.map((m) => {
              const active = primaryMuscles.includes(m);
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => toggleMuscle(primaryMuscles, setPrimaryMuscles, m)}
                  className={cn(
                    'yal-focus min-h-[36px] px-3 rounded-[9px] text-xs font-medium border transition-colors cursor-pointer',
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-foreground)] border-transparent'
                      : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                  )}
                >
                  {t(`muscle.${m}`)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Secondary muscles */}
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-[var(--text-muted)]">
            {t('exercise.form.secondaryMuscles')}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {MUSCLE_GROUPS.filter((m) => !primaryMuscles.includes(m)).map((m) => {
              const active = secondaryMuscles.includes(m);
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => toggleMuscle(secondaryMuscles, setSecondaryMuscles, m)}
                  className={cn(
                    'yal-focus min-h-[34px] px-2.5 rounded-[9px] text-xs font-medium border transition-colors cursor-pointer',
                    active
                      ? 'bg-[var(--text-primary)] text-[var(--bg-surface)] border-transparent'
                      : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                  )}
                >
                  {t(`muscle.${m}`)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Required equipment */}
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-[var(--text-muted)]">
            {t('exercise.form.equipmentRequired')}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {CORE_EQUIPMENT.map((eq) => {
              const active = equipmentRequired.includes(eq.id);
              return (
                <button
                  key={eq.id}
                  type="button"
                  onClick={() => toggleEquipment(eq.id)}
                  className={cn(
                    'yal-focus min-h-[36px] px-3 rounded-[9px] text-xs font-medium border transition-colors cursor-pointer',
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-foreground)] border-transparent'
                      : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                  )}
                >
                  {eq.name[lang]}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </Modal>
  );
}
