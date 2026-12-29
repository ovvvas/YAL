import { useMemo, useState } from 'react';
import { ChevronRight, Plus, Search, X } from 'lucide-react';
import { useAppSettings } from '../../core/context/AppSettingsContext';
import { cn } from '../../core/utils/cn';
import { localizeDigits } from '../../core/utils/format';
import {
  Button,
  Card,
  CardDivider,
  EmptyState,
  Modal,
  Toggle,
  useToast,
} from '../../shared/ui';
import { CORE_EQUIPMENT, EQUIPMENT_BY_ID } from '../equipment/catalog';
import type { EquipmentId } from '../equipment/types';
import { CustomExerciseModal } from './CustomExerciseModal';
import { ExerciseDetailModal } from './ExerciseDetailModal';
import { queryExercisesFromList } from './exerciseService';
import {
  EXERCISE_CATEGORIES,
  EXERCISE_DIFFICULTIES,
  MUSCLE_GROUPS,
  type Exercise,
  type ExerciseCategory,
  type ExerciseDifficulty,
  type MuscleGroup,
} from './types';

interface ExercisesPanelProps {
  allExercises: readonly Exercise[];
  ownedEquipmentIds: readonly EquipmentId[];
  onSaveCustom: (exercise: Exercise) => Promise<void>;
  onDeleteCustom: (id: string) => Promise<void>;
}

export function ExercisesPanel({
  allExercises,
  ownedEquipmentIds,
  onSaveCustom,
  onDeleteCustom,
}: ExercisesPanelProps) {
  const { settings, t } = useAppSettings();
  const { showToast } = useToast();
  const lang = settings.language;
  const altLang = lang === 'fa' ? 'en' : 'fa';

  const [search, setSearch] = useState('');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [category, setCategory] = useState<ExerciseCategory | 'all'>('all');
  const [difficulty, setDifficulty] = useState<ExerciseDifficulty | 'all'>('all');
  const [muscle, setMuscle] = useState<MuscleGroup | 'all'>('all');
  const [equipmentFilter, setEquipmentFilter] = useState<EquipmentId | 'bodyweight' | 'all'>('all');

  const [selectedExercise, setSelectedExercise] = useState<Exercise | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingExercise, setEditingExercise] = useState<Exercise | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Exercise | null>(null);

  const ownedSet = useMemo(() => new Set<string>(ownedEquipmentIds), [ownedEquipmentIds]);

  const filtered = useMemo(() => {
    const base = queryExercisesFromList(allExercises, {
      search,
      availableOnly,
      ownedEquipmentIds,
      category: category === 'all' ? undefined : category,
      difficulty: difficulty === 'all' ? undefined : difficulty,
      muscles: muscle === 'all' ? undefined : [muscle],
      equipmentIds:
        equipmentFilter !== 'all' && equipmentFilter !== 'bodyweight'
          ? [equipmentFilter]
          : undefined,
    });
    if (equipmentFilter === 'bodyweight') {
      return base.filter((ex) => ex.equipmentRequired.length === 0);
    }
    return base;
  }, [allExercises, search, availableOnly, ownedEquipmentIds, category, difficulty, muscle, equipmentFilter]);

  const hasFilters =
    search.trim().length > 0 ||
    availableOnly ||
    category !== 'all' ||
    difficulty !== 'all' ||
    muscle !== 'all' ||
    equipmentFilter !== 'all';

  const resetFilters = () => {
    setSearch('');
    setAvailableOnly(false);
    setCategory('all');
    setDifficulty('all');
    setMuscle('all');
    setEquipmentFilter('all');
  };

  const handleOpenCreate = () => {
    setEditingExercise(null);
    setEditorOpen(true);
  };

  const handleOpenEdit = (ex: Exercise) => {
    setSelectedExercise(null);
    setEditingExercise(ex);
    setEditorOpen(true);
  };

  const handleRequestDelete = (ex: Exercise) => {
    setSelectedExercise(null);
    setDeleteTarget(ex);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await onDeleteCustom(deleteTarget.id);
    setDeleteTarget(null);
    showToast(t('exercise.form.deletedToast'), 'info');
  };

  return (
    <div className="space-y-4">
      {/* Search + Availability + Create */}
      <Card padding="md" className="space-y-3.5">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('exercise.searchPlaceholder')}
              className="yal-focus w-full min-h-[44px] ps-10 pe-10 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label={t('exercise.clearSearch')}
                className="yal-focus min-h-[36px] min-w-[36px] absolute end-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <Button
            variant="primary"
            onClick={handleOpenCreate}
            iconStart={<Plus className="w-4 h-4" />}
          >
            {t('exercise.newCustom')}
          </Button>
        </div>

        {/* Availability switch & compact dropdown facets */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
          <div className="flex items-center justify-between lg:justify-start gap-3">
            <span className="text-sm font-medium text-[var(--text-primary)]">
              {t('exercise.availableOnly')}
            </span>
            <Toggle
              checked={availableOnly}
              onChange={setAvailableOnly}
              ariaLabel={t('exercise.availableOnly')}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select
              aria-label={t('exercise.filterCategory')}
              value={category}
              onChange={(e) => setCategory(e.target.value as ExerciseCategory | 'all')}
              className="yal-focus min-h-[40px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-sm text-[var(--text-primary)]"
            >
              <option value="all">
                {t('exercise.filterCategory')}: {t('exercise.filterAll')}
              </option>
              {EXERCISE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(`exercise.cat.${c}`)}
                </option>
              ))}
            </select>

            <select
              aria-label={t('exercise.filterDifficulty')}
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as ExerciseDifficulty | 'all')}
              className="yal-focus min-h-[40px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-sm text-[var(--text-primary)]"
            >
              <option value="all">
                {t('exercise.filterDifficulty')}: {t('exercise.filterAll')}
              </option>
              {EXERCISE_DIFFICULTIES.map((d) => (
                <option key={d} value={d}>
                  {t(`exercise.diff.${d}`)}
                </option>
              ))}
            </select>

            <select
              aria-label={t('exercise.filterMuscle')}
              value={muscle}
              onChange={(e) => setMuscle(e.target.value as MuscleGroup | 'all')}
              className="yal-focus min-h-[40px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-sm text-[var(--text-primary)]"
            >
              <option value="all">
                {t('exercise.filterMuscle')}: {t('exercise.filterAll')}
              </option>
              {MUSCLE_GROUPS.map((m) => (
                <option key={m} value={m}>
                  {t(`muscle.${m}`)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Interactive equipment filter strip */}
        <div
          className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1"
          role="radiogroup"
          aria-label={t('exercise.filterEquipment')}
        >
          <button
            type="button"
            role="radio"
            aria-checked={equipmentFilter === 'all'}
            onClick={() => setEquipmentFilter('all')}
            className={cn(
              'yal-focus min-h-[36px] px-3 rounded-[9px] text-xs font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer',
              equipmentFilter === 'all'
                ? 'bg-[var(--text-primary)] text-[var(--bg-surface)] border-transparent'
                : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
            )}
          >
            {t('exercise.filterAll')}
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={equipmentFilter === 'bodyweight'}
            onClick={() => setEquipmentFilter('bodyweight')}
            className={cn(
              'yal-focus min-h-[36px] px-3 rounded-[9px] text-xs font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer',
              equipmentFilter === 'bodyweight'
                ? 'bg-[var(--text-primary)] text-[var(--bg-surface)] border-transparent'
                : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
            )}
          >
            {t('exercise.bodyweight')}
          </button>
          {CORE_EQUIPMENT.map((eq) => {
            const active = equipmentFilter === eq.id;
            return (
              <button
                key={eq.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setEquipmentFilter(eq.id)}
                className={cn(
                  'yal-focus min-h-[36px] px-3 rounded-[9px] text-xs font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer',
                  active
                    ? 'bg-[var(--text-primary)] text-[var(--bg-surface)] border-transparent'
                    : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                )}
              >
                {eq.name[lang]}
              </button>
            );
          })}
        </div>

        {/* Result count & reset */}
        <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)] pt-1 border-t border-[var(--border-subtle)]">
          <span className="font-num">
            {t('exercise.availableCount', {
              count: localizeDigits(filtered.length, settings.numeralStyle),
            })}
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="yal-focus text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
            >
              {t('exercise.resetFilters')}
            </button>
          )}
        </div>
      </Card>

      {/* Results list */}
      {filtered.length === 0 ? (
        <EmptyState
          title={t('exercise.noMatchesTitle')}
          description={t('exercise.noMatchesDesc')}
          actions={
            <Button variant="secondary" onClick={resetFilters}>
              {t('exercise.resetFilters')}
            </Button>
          }
        />
      ) : (
        <Card padding="none" className="overflow-hidden">
          {filtered.map((ex, idx) => {
            const eqLabel =
              ex.equipmentRequired.length === 0
                ? t('exercise.bodyweight')
                : ex.equipmentRequired
                    .map((id) => EQUIPMENT_BY_ID[id]?.name[lang] ?? id)
                    .join(', ');
            const muscleLabel = ex.primaryMuscles.map((m) => t(`muscle.${m}`)).join(', ');

            return (
              <div key={ex.id}>
                {idx > 0 && <CardDivider />}
                <button
                  type="button"
                  onClick={() => setSelectedExercise(ex)}
                  className="yal-focus w-full px-5 py-3.5 flex items-center justify-between gap-4 text-start hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-[15px] font-semibold text-[var(--text-primary)]">
                        {ex.name[lang] || ex.name[altLang]}
                      </span>
                      <span className="text-xs text-[var(--text-muted)]">
                        {ex.name[altLang]}
                      </span>
                      {ex.isCustom && (
                        <span className="text-xs font-semibold text-[var(--accent)]">
                          · {t('exercise.customTag')}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)] leading-relaxed">
                      {t(`exercise.cat.${ex.category}`)} · {t(`exercise.diff.${ex.difficulty}`)} ·{' '}
                      {muscleLabel} · {eqLabel}
                    </p>
                  </div>

                  <ChevronRight className="w-4 h-4 text-[var(--text-muted)] rtl-flip shrink-0" />
                </button>
              </div>
            );
          })}
        </Card>
      )}

      {/* Detail view sheet */}
      <ExerciseDetailModal
        exercise={selectedExercise}
        ownedEquipmentIds={ownedSet}
        onClose={() => setSelectedExercise(null)}
        onEdit={handleOpenEdit}
        onDelete={handleRequestDelete}
      />

      {/* Custom create/edit sheet */}
      <CustomExerciseModal
        open={editorOpen}
        editing={editingExercise}
        onClose={() => setEditorOpen(false)}
        onSave={onSaveCustom}
      />

      {/* Delete confirmation */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={t('exercise.confirmDeleteTitle')}
        maxWidthClass="sm:max-w-sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" onClick={() => void handleConfirmDelete()}>
              {t('exercise.deleteCustom')}
            </Button>
          </>
        }
      >
        <p className="leading-relaxed">{t('exercise.confirmDeleteBody')}</p>
      </Modal>
    </div>
  );
}
