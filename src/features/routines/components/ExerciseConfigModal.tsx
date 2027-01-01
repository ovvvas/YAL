import { useEffect, useMemo, useState } from 'react';
import { useAppSettings } from '../../../core/context/AppSettingsContext';
import { Button, Modal, SegmentedControl } from '../../../shared/ui';
import { isDynamicExercise, isIsometricExercise } from '../../exercises/exerciseService';
import { MUSCLE_GROUPS, type Exercise, type MuscleGroup } from '../../exercises/types';
import type { ExerciseEntry } from '../types';

export interface ExerciseConfigModalProps {
  open: boolean;
  onClose: () => void;
  exercises: readonly Exercise[];
  initialEntry: ExerciseEntry | null;
  onSave: (entry: ExerciseEntry) => void;
}

export function ExerciseConfigModal({
  open,
  onClose,
  exercises,
  initialEntry,
  onSave,
}: ExerciseConfigModalProps) {
  const { settings, t } = useAppSettings();
  const [sourceMode, setSourceMode] = useState<'library' | 'custom'>('library');
  const [search, setSearch] = useState('');
  const [selectedExId, setSelectedExId] = useState('');
  const [customName, setCustomName] = useState('');
  const [customMuscle, setCustomMuscle] = useState<MuscleGroup>('full-body');

  const [trackingMode, setTrackingMode] = useState<'reps' | 'time'>('reps');
  const [sets, setSets] = useState('3');
  const [reps, setReps] = useState('10');
  const [durationSec, setDurationSec] = useState('45');
  const [weight, setWeight] = useState('');
  const [rpe, setRpe] = useState('');
  const [restSec, setRestSec] = useState('60');
  const [supersetGroupId, setSupersetGroupId] = useState('');
  const [notes, setNotes] = useState('');

  const dynamicExercises = useMemo(
    () => exercises.filter(isDynamicExercise),
    [exercises]
  );

  const isometricExercises = useMemo(
    () => exercises.filter(isIsometricExercise),
    [exercises]
  );

  useEffect(() => {
    if (!open) return;
    setSearch('');
    if (initialEntry) {
      const libEx = exercises.find((e) => e.id === initialEntry.exerciseId);
      const existsInLib = Boolean(libEx);
      setSourceMode(existsInLib ? 'library' : 'custom');
      const resolvedMode: 'reps' | 'time' = libEx
        ? isIsometricExercise(libEx)
          ? 'time'
          : 'reps'
        : initialEntry.durationSec && !initialEntry.reps
          ? 'time'
          : 'reps';
      setTrackingMode(resolvedMode);
      const pool = resolvedMode === 'time' ? isometricExercises : dynamicExercises;
      setSelectedExId(
        existsInLib ? initialEntry.exerciseId : (pool[0]?.id ?? exercises[0]?.id ?? '')
      );
      setCustomName(existsInLib ? '' : initialEntry.name);
      setCustomMuscle(initialEntry.muscleGroups?.[0] ?? 'full-body');
      setSets(String(initialEntry.sets || 3));
      setReps(String(initialEntry.reps ?? 10));
      setDurationSec(String(initialEntry.durationSec ?? 45));
      setWeight(initialEntry.weight !== undefined ? String(initialEntry.weight) : '');
      setRpe(initialEntry.rpe !== undefined ? String(initialEntry.rpe) : '');
      setRestSec(String(initialEntry.restSec ?? 60));
      setSupersetGroupId(initialEntry.supersetGroupId ?? '');
      setNotes(initialEntry.notes ?? '');
    } else {
      setSourceMode('library');
      setTrackingMode('reps');
      setSelectedExId(dynamicExercises[0]?.id ?? exercises[0]?.id ?? '');
      setCustomName('');
      setCustomMuscle('full-body');
      setSets('3');
      setReps('10');
      setDurationSec('45');
      setWeight('');
      setRpe('');
      setRestSec('60');
      setSupersetGroupId('');
      setNotes('');
    }
  }, [open, initialEntry, exercises, dynamicExercises, isometricExercises]);

  const unitMatchedExercises = useMemo(
    () => (trackingMode === 'time' ? isometricExercises : dynamicExercises),
    [trackingMode, isometricExercises, dynamicExercises]
  );

  const filteredExercises = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return unitMatchedExercises.slice(0, 80);
    return unitMatchedExercises
      .filter(
        (e) =>
          e.name.en.toLowerCase().includes(q) ||
          e.name.fa.toLowerCase().includes(q) ||
          e.primaryMuscles.some((m) => m.includes(q))
      )
      .slice(0, 80);
  }, [unitMatchedExercises, search]);

  const handleTrackingModeChange = (nextMode: 'reps' | 'time') => {
    setTrackingMode(nextMode);
    if (sourceMode === 'library') {
      const pool = nextMode === 'time' ? isometricExercises : dynamicExercises;
      if (pool.length > 0 && !pool.some((e) => e.id === selectedExId)) {
        setSelectedExId(pool[0].id);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const setsNum = Math.max(1, Math.min(30, Math.floor(Number(sets) || 3)));
    const restNum = Math.max(0, Math.min(600, Math.floor(Number(restSec) || 0)));
    const weightNum = weight.trim() && Number(weight) > 0 ? Number(weight) : undefined;
    const rpeNum =
      rpe.trim() && Number(rpe) >= 1 && Number(rpe) <= 10 ? Number(rpe) : undefined;

    if (sourceMode === 'library') {
      const ex =
        unitMatchedExercises.find((item) => item.id === selectedExId) ??
        unitMatchedExercises[0] ??
        exercises.find((item) => item.id === selectedExId) ??
        exercises[0];
      if (!ex) return;
      onSave({
        id: initialEntry?.id ?? `entry-${Date.now()}`,
        exerciseId: ex.id,
        name: ex.name[settings.language],
        nameLocalized: ex.name,
        sets: setsNum,
        reps: trackingMode === 'reps' ? Math.max(1, Math.floor(Number(reps) || 10)) : undefined,
        durationSec:
          trackingMode === 'time' ? Math.max(5, Math.floor(Number(durationSec) || 45)) : undefined,
        weight: weightNum,
        rpe: rpeNum,
        restSec: restNum,
        notes: notes.trim() || undefined,
        order: initialEntry?.order ?? 0,
        supersetGroupId: supersetGroupId.trim() || undefined,
        muscleGroups: ex.primaryMuscles,
      });
    } else {
      const cleanName = customName.trim();
      if (!cleanName) return;
      onSave({
        id: initialEntry?.id ?? `entry-${Date.now()}`,
        exerciseId: initialEntry?.exerciseId?.startsWith('custom-')
          ? initialEntry.exerciseId
          : `custom-${Date.now()}`,
        name: cleanName,
        nameLocalized: { en: cleanName, fa: cleanName },
        sets: setsNum,
        reps: trackingMode === 'reps' ? Math.max(1, Math.floor(Number(reps) || 10)) : undefined,
        durationSec:
          trackingMode === 'time' ? Math.max(5, Math.floor(Number(durationSec) || 45)) : undefined,
        weight: weightNum,
        rpe: rpeNum,
        restSec: restNum,
        notes: notes.trim() || undefined,
        order: initialEntry?.order ?? 0,
        supersetGroupId: supersetGroupId.trim() || undefined,
        muscleGroups: [customMuscle],
      });
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialEntry ? t('routines.editExercise') : t('routines.addExercise')}
      maxWidthClass="sm:max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <SegmentedControl<'library' | 'custom'>
          ariaLabel={t('routines.exerciseSource')}
          value={sourceMode}
          fullWidth
          onChange={setSourceMode}
          options={[
            { value: 'library', label: t('routines.sourceLibrary') },
            { value: 'custom', label: t('routines.sourceCustom') },
          ]}
        />

        {sourceMode === 'library' ? (
          <div className="space-y-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('routines.searchExercisePlaceholder')}
              className="yal-focus w-full min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)]"
            />
            <select
              value={selectedExId}
              onChange={(e) => setSelectedExId(e.target.value)}
              required
              className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)] cursor-pointer"
            >
              {filteredExercises.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name[settings.language]}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs text-[var(--text-secondary)]">
              <span>{t('routines.customExName')}</span>
              <input
                type="text"
                required
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder={t('routines.customExPlaceholder')}
                className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)]"
              />
            </label>
            <label className="space-y-1 text-xs text-[var(--text-secondary)]">
              <span>{t('goals.muscleLabel')}</span>
              <select
                value={customMuscle}
                onChange={(e) => setCustomMuscle(e.target.value as MuscleGroup)}
                className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)] cursor-pointer"
              >
                {MUSCLE_GROUPS.map((m) => (
                  <option key={m} value={m}>
                    {t(`muscle.${m}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        <SegmentedControl<'reps' | 'time'>
          ariaLabel={t('routines.trackingType')}
          value={trackingMode}
          fullWidth
          onChange={handleTrackingModeChange}
          options={[
            { value: 'reps', label: t('routines.modeReps') },
            { value: 'time', label: t('routines.modeTime') },
          ]}
        />

        <div className="grid grid-cols-3 gap-3">
          <label className="space-y-1 text-xs text-[var(--text-secondary)]">
            <span>{t('analytics.setsUnit')}</span>
            <input
              type="number"
              min={1}
              max={30}
              required
              value={sets}
              onChange={(e) => setSets(e.target.value)}
              className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
            />
          </label>

          {trackingMode === 'reps' ? (
            <label className="space-y-1 text-xs text-[var(--text-secondary)]">
              <span>{t('challenges.repsUnit')}</span>
              <input
                type="number"
                min={1}
                max={500}
                required
                value={reps}
                onChange={(e) => setReps(e.target.value)}
                className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
              />
            </label>
          ) : (
            <label className="space-y-1 text-xs text-[var(--text-secondary)]">
              <span>{t('routines.durationSec')}</span>
              <input
                type="number"
                min={5}
                max={3600}
                required
                value={durationSec}
                onChange={(e) => setDurationSec(e.target.value)}
                className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
              />
            </label>
          )}

          <label className="space-y-1 text-xs text-[var(--text-secondary)]">
            <span>{t('routines.restSec')}</span>
            <input
              type="number"
              min={0}
              max={600}
              value={restSec}
              onChange={(e) => setRestSec(e.target.value)}
              className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
            />
          </label>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <label className="space-y-1 text-xs text-[var(--text-secondary)]">
            <span>{t('routines.weightOptional')}</span>
            <input
              type="number"
              step="0.5"
              min={0}
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
            />
          </label>
          <label className="space-y-1 text-xs text-[var(--text-secondary)]">
            <span>RPE (1–10)</span>
            <input
              type="number"
              step="0.5"
              min={1}
              max={10}
              value={rpe}
              onChange={(e) => setRpe(e.target.value)}
              className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
            />
          </label>
          <label className="space-y-1 text-xs text-[var(--text-secondary)]">
            <span>{t('routines.supersetTag')}</span>
            <input
              type="text"
              maxLength={4}
              value={supersetGroupId}
              placeholder="A"
              onChange={(e) => setSupersetGroupId(e.target.value.toUpperCase())}
              className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
            />
          </label>
        </div>

        <label className="block space-y-1 text-xs text-[var(--text-secondary)]">
          <span>{t('routines.exerciseNotes')}</span>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('routines.exerciseNotesPlaceholder')}
            className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)]"
          />
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="primary">
            {t('common.save')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
