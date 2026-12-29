import { useMemo, useState } from 'react';
import { Play, RefreshCw } from 'lucide-react';
import { useAppSettings } from '../../core/context/AppSettingsContext';
import { cn } from '../../core/utils/cn';
import { localizeDigits } from '../../core/utils/format';
import { Button, Card, CardDivider, SegmentedControl } from '../../shared/ui';
import { CORE_EQUIPMENT, EQUIPMENT_BY_ID } from '../equipment/catalog';
import type { EquipmentId } from '../equipment/types';
import type { Exercise } from '../exercises/types';
import type { Wod } from '../wods/types';
import {
  generateQuickWorkout,
  type QuickDuration,
  type QuickFocus,
} from './generator';

const DURATIONS: readonly QuickDuration[] = [5, 10, 15, 20, 30, 45];
const FOCUSES: readonly QuickFocus[] = ['full-body', 'upper', 'lower', 'core', 'conditioning'];

interface QuickWorkoutPanelProps {
  allExercises: readonly Exercise[];
  exercisesById: ReadonlyMap<string, Exercise>;
  savedEquipmentIds: readonly EquipmentId[];
  onStartWod: (wod: Wod) => void;
}

export function QuickWorkoutPanel({
  allExercises,
  exercisesById,
  savedEquipmentIds,
  onStartWod,
}: QuickWorkoutPanelProps) {
  const { settings, t } = useAppSettings();
  const lang = settings.language;

  const [duration, setDuration] = useState<QuickDuration>(15);
  const [difficulty, setDifficulty] = useState<'beginner' | 'intermediate' | 'advanced'>(
    'intermediate'
  );
  const [focus, setFocus] = useState<QuickFocus>('full-body');
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [overrideEquipment, setOverrideEquipment] = useState<EquipmentId[] | null>(null);
  const [seed, setSeed] = useState<number>(101);

  const activeEquipmentIds = overrideEquipment ?? savedEquipmentIds;

  const generated = useMemo(
    () =>
      generateQuickWorkout(allExercises, {
        durationMinutes: duration,
        difficulty,
        focus,
        equipmentIds: activeEquipmentIds,
        seed,
      }),
    [allExercises, duration, difficulty, focus, activeEquipmentIds, seed]
  );

  const toggleOverrideItem = (id: EquipmentId) => {
    const base = overrideEquipment ?? [...savedEquipmentIds];
    const next = base.includes(id) ? base.filter((eq) => eq !== id) : [...base, id];
    setOverrideEquipment(next);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Simple 2-input primary flow + optional focus/gear override */}
      <Card padding="md" className="lg:col-span-6 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {t('quick.title')}
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
            {t('quick.subtitle')}
          </p>
        </div>

        {/* Duration */}
        <div className="space-y-2">
          <span className="block text-xs font-medium text-[var(--text-muted)]">
            {t('quick.durationLabel')}
          </span>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {DURATIONS.map((m) => {
              const active = duration === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setDuration(m)}
                  className={cn(
                    'yal-focus min-h-[44px] rounded-[11px] border text-sm font-bold font-num transition-colors cursor-pointer',
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-foreground)] border-transparent'
                      : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                  )}
                >
                  {localizeDigits(m, settings.numeralStyle)}
                  {t('timer.field.unitMin')}
                </button>
              );
            })}
          </div>
        </div>

        {/* Difficulty */}
        <div className="space-y-2">
          <span className="block text-xs font-medium text-[var(--text-muted)]">
            {t('quick.difficultyLabel')}
          </span>
          <SegmentedControl<'beginner' | 'intermediate' | 'advanced'>
            ariaLabel={t('quick.difficultyLabel')}
            value={difficulty}
            onChange={setDifficulty}
            fullWidth
            options={[
              { value: 'beginner', label: t('wod.diff.beginner') },
              { value: 'intermediate', label: t('wod.diff.intermediate') },
              { value: 'advanced', label: t('wod.diff.advanced') },
            ]}
          />
        </div>

        {/* Focus area */}
        <div className="space-y-2">
          <span className="block text-xs font-medium text-[var(--text-muted)]">
            {t('quick.focusLabel')}
          </span>
          <div className="flex flex-wrap gap-1.5" role="radiogroup">
            {FOCUSES.map((f) => {
              const active = focus === f;
              return (
                <button
                  key={f}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setFocus(f)}
                  className={cn(
                    'yal-focus min-h-[38px] px-3.5 rounded-[10px] text-xs font-medium border transition-colors cursor-pointer',
                    active
                      ? 'bg-[var(--text-primary)] text-[var(--bg-surface)] border-transparent'
                      : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                  )}
                >
                  {t(`quick.focus.${f}`)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional equipment override */}
        <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[var(--text-muted)] font-num">
              {t('quick.usingSavedGear', {
                count: localizeDigits(activeEquipmentIds.length, settings.numeralStyle),
              })}
            </span>
            <button
              type="button"
              onClick={() => setOverrideOpen((v) => !v)}
              className="yal-focus text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer shrink-0"
            >
              {overrideOpen ? t('common.close') : t('quick.editGear')}
            </button>
          </div>

          {overrideOpen && (
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap gap-1.5">
                {CORE_EQUIPMENT.map((eq) => {
                  const selected = activeEquipmentIds.includes(eq.id);
                  return (
                    <button
                      key={eq.id}
                      type="button"
                      onClick={() => toggleOverrideItem(eq.id)}
                      className={cn(
                        'yal-focus min-h-[36px] px-3 rounded-[9px] text-xs font-medium border cursor-pointer',
                        selected
                          ? 'bg-[var(--accent)] text-[var(--accent-foreground)] border-transparent'
                          : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                      )}
                    >
                      {eq.name[lang]}
                    </button>
                  );
                })}
              </div>
              {overrideEquipment !== null && (
                <button
                  type="button"
                  onClick={() => setOverrideEquipment(null)}
                  className="yal-focus text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] underline cursor-pointer"
                >
                  {t('quick.useSavedGear')}
                </button>
              )}
            </div>
          )}
        </div>

        <Button
          variant="secondary"
          fullWidth
          onClick={() => setSeed((s) => s + 17)}
          iconStart={<RefreshCw className="w-4 h-4" />}
        >
          {t('quick.regenerate')}
        </Button>
      </Card>

      {/* Instant generated workout preview & Launch CTA */}
      <Card padding="none" className="lg:col-span-6 overflow-hidden">
        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-[var(--text-muted)]">{t('quick.previewLabel')}</p>
          <h3 className="text-xl font-bold text-[var(--text-primary)]">
            {generated.title[lang]}
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            {t(`wod.fmt.${generated.format}`)} · {t(`wod.diff.${generated.difficulty}`)} ·{' '}
            <span className="font-num">
              {t('wod.minutesShort', {
                m: localizeDigits(generated.estimatedMinutes, settings.numeralStyle),
              })}
            </span>
            {generated.roundsLabel ? ` · ${generated.roundsLabel[lang]}` : ''}
          </p>
        </div>

        <CardDivider />

        <ul className="divide-y divide-[var(--border-subtle)]">
          {generated.blocks.map((block, idx) => {
            const ex = exercisesById.get(block.exerciseId);
            const prescription = block.reps
              ? t('wod.repsLabel', {
                  n: localizeDigits(block.reps, settings.numeralStyle),
                })
              : block.durationSec
                ? t('wod.secLabel', {
                    n: localizeDigits(block.durationSec, settings.numeralStyle),
                  })
                : block.distanceMeters
                  ? t('wod.metersLabel', {
                      n: localizeDigits(block.distanceMeters, settings.numeralStyle),
                    })
                  : '';

            return (
              <li
                key={`${block.exerciseId}-${idx}`}
                className="px-5 py-3.5 flex items-center justify-between gap-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-[var(--text-primary)] truncate">
                    {ex ? ex.name[lang] : block.exerciseId}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {ex
                      ? ex.equipmentRequired.length === 0
                        ? t('exercise.bodyweight')
                        : ex.equipmentRequired
                            .map((id) => EQUIPMENT_BY_ID[id]?.name[lang] ?? id)
                            .join(', ')
                      : ''}
                  </p>
                </div>
                <span className="font-num text-xs font-bold text-[var(--accent)] shrink-0">
                  {prescription}
                </span>
              </li>
            );
          })}
        </ul>

        <div className="p-5 border-t border-[var(--border-subtle)]">
          <Button
            variant="primary"
            size="lg"
            fullWidth
            onClick={() => onStartWod(generated)}
            iconStart={<Play className="w-5 h-5" />}
          >
            {t('wod.startWorkout')}
          </Button>
        </div>
      </Card>
    </div>
  );
}
