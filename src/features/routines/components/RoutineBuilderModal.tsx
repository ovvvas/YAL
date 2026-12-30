import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  Link2,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useAppSettings } from '../../../core/context/AppSettingsContext';
import { localizeDigits } from '../../../core/utils/format';
import { Button, Modal } from '../../../shared/ui';
import type { Exercise, ExerciseDifficulty } from '../../exercises/types';
import {
  estimateRoutineDurationMin,
  normalizeExerciseOrder,
  reorderExercises,
} from '../routineUtils';
import { ROUTINE_COLORS } from '../seedRoutines';
import type {
  ExerciseEntry,
  RoutineGoal,
  RoutineIconId,
  WorkoutRoutine,
} from '../types';
import { ExerciseConfigModal } from './ExerciseConfigModal';
import { ROUTINE_ICON_OPTIONS, RoutineIcon } from './RoutineIcons';

export interface RoutineBuilderModalProps {
  open: boolean;
  onClose: () => void;
  initialRoutine: WorkoutRoutine | null;
  exercises: readonly Exercise[];
  onSave: (routine: WorkoutRoutine) => Promise<void>;
}

const GOALS: readonly RoutineGoal[] = ['strength', 'hypertrophy', 'endurance', 'mobility'];
const DIFFICULTIES: readonly ExerciseDifficulty[] = ['beginner', 'intermediate', 'advanced'];

export function RoutineBuilderModal({
  open,
  onClose,
  initialRoutine,
  exercises,
  onSave,
}: RoutineBuilderModalProps) {
  const { settings, t } = useAppSettings();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [goal, setGoal] = useState<RoutineGoal>('hypertrophy');
  const [difficulty, setDifficulty] = useState<ExerciseDifficulty>('intermediate');
  const [color, setColor] = useState<string>(ROUTINE_COLORS[0]);
  const [icon, setIcon] = useState<RoutineIconId>('dumbbell');
  const [manualDuration, setManualDuration] = useState(false);
  const [durationOverride, setDurationOverride] = useState('40');
  const [entries, setEntries] = useState<ExerciseEntry[]>([]);
  const [titleError, setTitleError] = useState('');

  // Drag & drop state
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);

  // Exercise modal state
  const [exModalOpen, setExModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<ExerciseEntry | null>(null);

  useEffect(() => {
    if (!open) return;
    setTitleError('');
    if (initialRoutine) {
      setTitle(initialRoutine.title);
      setDescription(initialRoutine.description);
      setGoal(initialRoutine.goal);
      setDifficulty(initialRoutine.difficulty);
      setColor(initialRoutine.color);
      setIcon(initialRoutine.icon);
      setManualDuration(Boolean(initialRoutine.manualDurationOverride));
      setDurationOverride(String(initialRoutine.estimatedDurationMin));
      setEntries([...initialRoutine.exercises].sort((a, b) => a.order - b.order));
    } else {
      setTitle('');
      setDescription('');
      setGoal('hypertrophy');
      setDifficulty('intermediate');
      setColor(ROUTINE_COLORS[0]);
      setIcon('dumbbell');
      setManualDuration(false);
      setDurationOverride('35');
      setEntries([]);
    }
  }, [open, initialRoutine]);

  const autoDuration = estimateRoutineDurationMin(entries);
  const effectiveDuration = manualDuration
    ? Math.max(5, Math.min(300, Math.round(Number(durationOverride) || autoDuration || 30)))
    : autoDuration;

  const handleSaveEntry = (entry: ExerciseEntry) => {
    setEntries((prev) => {
      const idx = prev.findIndex((e) => e.id === entry.id);
      const next =
        idx >= 0 ? prev.map((e, i) => (i === idx ? entry : e)) : [...prev, entry];
      return normalizeExerciseOrder(next);
    });
  };

  const handleRemoveEntry = (id: string) => {
    setEntries((prev) => normalizeExerciseOrder(prev.filter((e) => e.id !== id)));
  };

  const handleMove = (fromIdx: number, toIdx: number) => {
    setEntries((prev) => reorderExercises(prev, fromIdx, toIdx));
  };

  const handlePersist = async (asDraft: boolean) => {
    if (!title.trim()) {
      setTitleError(t('routines.titleRequired'));
      return;
    }
    const now = new Date().toISOString();
    const routine: WorkoutRoutine = {
      id: initialRoutine?.id ?? `rt-${Date.now()}`,
      title: title.trim(),
      description: description.trim(),
      goal,
      color,
      icon,
      difficulty,
      estimatedDurationMin: effectiveDuration,
      manualDurationOverride: manualDuration,
      exercises: normalizeExerciseOrder(entries),
      isDraft: asDraft,
      createdAt: initialRoutine?.createdAt ?? now,
      updatedAt: now,
    };
    await onSave(routine);
    onClose();
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={initialRoutine ? t('routines.editTitle') : t('routines.createTitle')}
        maxWidthClass="sm:max-w-2xl"
      >
        <div className="space-y-5">
          {/* Core Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs text-[var(--text-secondary)] sm:col-span-2">
              <span>{t('routines.fieldTitle')}</span>
              <input
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (titleError) setTitleError('');
                }}
                placeholder={t('routines.fieldTitlePlaceholder')}
                className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)]"
              />
              {titleError && <span className="text-[11px] text-[var(--danger)]">{titleError}</span>}
            </label>

            <label className="space-y-1 text-xs text-[var(--text-secondary)] sm:col-span-2">
              <span>{t('routines.fieldDesc')}</span>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t('routines.fieldDescPlaceholder')}
                className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)]"
              />
            </label>

            <label className="space-y-1 text-xs text-[var(--text-secondary)]">
              <span>{t('routines.fieldGoal')}</span>
              <select
                value={goal}
                onChange={(e) => setGoal(e.target.value as RoutineGoal)}
                className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)] cursor-pointer"
              >
                {GOALS.map((g) => (
                  <option key={g} value={g}>
                    {t(`routines.goal.${g}`)}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs text-[var(--text-secondary)]">
              <span>{t('routines.fieldDifficulty')}</span>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as ExerciseDifficulty)}
                className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)] cursor-pointer"
              >
                {DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {t(`exercise.diff.${d}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Color & Icon Pickers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <span className="text-xs text-[var(--text-secondary)]">{t('routines.fieldColor')}</span>
              <div className="flex flex-wrap gap-2">
                {ROUTINE_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={hex}
                    onClick={() => setColor(hex)}
                    className={`h-8 w-8 rounded-full transition-transform cursor-pointer ${
                      color === hex ? 'ring-2 ring-offset-2 ring-[var(--text-primary)] scale-110' : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs text-[var(--text-secondary)]">{t('routines.fieldIcon')}</span>
              <div className="flex flex-wrap gap-1.5">
                {ROUTINE_ICON_OPTIONS.map((ic) => (
                  <button
                    key={ic}
                    type="button"
                    aria-label={ic}
                    onClick={() => setIcon(ic)}
                    className={`yal-focus h-9 w-9 inline-flex items-center justify-center rounded-xl border cursor-pointer transition-colors ${
                      icon === ic
                        ? 'border-transparent text-white'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                    style={icon === ic ? { backgroundColor: color } : undefined}
                  >
                    <RoutineIcon icon={ic} className="w-4 h-4" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Duration Control */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--bg-surface-muted)] px-3.5 py-2.5">
            <div className="text-xs text-[var(--text-secondary)]">
              {t('routines.estDuration')}:{' '}
              <strong className="font-num text-[var(--text-primary)]">
                {localizeDigits(effectiveDuration, settings.numeralStyle)} {t('analytics.minUnit')}
              </strong>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={manualDuration}
                onChange={(e) => {
                  setManualDuration(e.target.checked);
                  if (e.target.checked && autoDuration > 0) {
                    setDurationOverride(String(autoDuration));
                  }
                }}
                className="accent-[var(--accent)]"
              />
              <span>{t('routines.manualDuration')}</span>
              {manualDuration && (
                <input
                  type="number"
                  min={5}
                  max={300}
                  value={durationOverride}
                  onChange={(e) => setDurationOverride(e.target.value)}
                  className="yal-focus w-16 min-h-[30px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs font-num text-[var(--text-primary)]"
                />
              )}
            </label>
          </div>

          {/* Exercises List with Drag & Drop + Accessible Up/Down */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                {t('routines.exercisesHeader')} ({localizeDigits(entries.length, settings.numeralStyle)})
              </h3>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                iconStart={<Plus className="w-4 h-4" />}
                onClick={() => {
                  setEditingEntry(null);
                  setExModalOpen(true);
                }}
              >
                {t('routines.addExercise')}
              </Button>
            </div>

            {entries.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] py-6 text-center text-xs text-[var(--text-muted)]">
                {t('routines.noExercisesYet')}
              </div>
            ) : (
              <div className="space-y-2">
                {entries.map((entry, idx) => (
                  <div
                    key={entry.id}
                    draggable
                    onDragStart={() => setDragIdx(idx)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverIdx(idx);
                    }}
                    onDragLeave={() => setDragOverIdx(null)}
                    onDrop={() => {
                      if (dragIdx !== null && dragIdx !== idx) {
                        handleMove(dragIdx, idx);
                      }
                      setDragIdx(null);
                      setDragOverIdx(null);
                    }}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 bg-[var(--bg-surface)] transition-colors ${
                      dragOverIdx === idx
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)]'
                    }`}
                  >
                    <GripVertical
                      className="w-4 h-4 text-[var(--text-muted)] shrink-0 cursor-grab active:cursor-grabbing"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-[var(--text-primary)]">
                        <span className="truncate">
                          {entry.nameLocalized?.[settings.language] ?? entry.name}
                        </span>
                        {entry.supersetGroupId && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                            <Link2 className="w-2.5 h-2.5" />
                            {entry.supersetGroupId}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] font-num mt-0.5">
                        {localizeDigits(entry.sets, settings.numeralStyle)} ×{' '}
                        {entry.durationSec
                          ? `${localizeDigits(entry.durationSec, settings.numeralStyle)}s`
                          : `${localizeDigits(entry.reps ?? 10, settings.numeralStyle)} ${t('challenges.repsUnit')}`}
                        {entry.restSec > 0
                          ? ` · ${t('routines.restShort').replace('{s}', localizeDigits(entry.restSec, settings.numeralStyle))}`
                          : ''}
                        {entry.notes ? ` · ${entry.notes}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        aria-label={t('routines.moveUp')}
                        onClick={() => handleMove(idx, idx - 1)}
                        className="yal-focus min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === entries.length - 1}
                        aria-label={t('routines.moveDown')}
                        onClick={() => handleMove(idx, idx + 1)}
                        className="yal-focus min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={t('profile.edit')}
                        onClick={() => {
                          setEditingEntry(entry);
                          setExModalOpen(true);
                        }}
                        className="yal-focus min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={t('profile.delete')}
                        onClick={() => handleRemoveEntry(entry.id)}
                        className="yal-focus min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
            <Button type="button" variant="ghost" onClick={() => void handlePersist(true)}>
              {t('routines.saveDraft')}
            </Button>
            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" onClick={onClose}>
                {t('common.cancel')}
              </Button>
              <Button type="button" variant="primary" onClick={() => void handlePersist(false)}>
                {t('common.save')}
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      <ExerciseConfigModal
        open={exModalOpen}
        onClose={() => setExModalOpen(false)}
        exercises={exercises}
        initialEntry={editingEntry}
        onSave={handleSaveEntry}
      />
    </>
  );
}
