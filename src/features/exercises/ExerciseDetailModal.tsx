import { Pencil, Trash2 } from 'lucide-react';
import { useAppSettings } from '../../core/context/AppSettingsContext';
import { Button, CardDivider, Modal } from '../../shared/ui';
import { EQUIPMENT_BY_ID } from '../equipment/catalog';
import { isExerciseAvailable } from './exerciseService';
import type { Exercise } from './types';

interface ExerciseDetailModalProps {
  exercise: Exercise | null;
  ownedEquipmentIds: ReadonlySet<string>;
  onClose: () => void;
  onEdit: (exercise: Exercise) => void;
  onDelete: (exercise: Exercise) => void;
}

export function ExerciseDetailModal({
  exercise,
  ownedEquipmentIds,
  onClose,
  onEdit,
  onDelete,
}: ExerciseDetailModalProps) {
  const { settings, t } = useAppSettings();
  if (!exercise) return null;

  const lang = settings.language;
  const altLang = lang === 'fa' ? 'en' : 'fa';
  const available = isExerciseAvailable(exercise, ownedEquipmentIds);

  const primaryText = exercise.primaryMuscles.map((m) => t(`muscle.${m}`)).join(' · ');
  const secondaryText =
    exercise.secondaryMuscles.length > 0
      ? exercise.secondaryMuscles.map((m) => t(`muscle.${m}`)).join(' · ')
      : '—';

  const requiredText =
    exercise.equipmentRequired.length === 0
      ? t('exercise.bodyweight')
      : exercise.equipmentRequired
          .map((id) => EQUIPMENT_BY_ID[id]?.name[lang] ?? id)
          .join(' · ');

  const optionalText =
    exercise.equipmentOptional && exercise.equipmentOptional.length > 0
      ? exercise.equipmentOptional
          .map((id) => EQUIPMENT_BY_ID[id]?.name[lang] ?? id)
          .join(' · ')
      : null;

  return (
    <Modal
      open={Boolean(exercise)}
      onClose={onClose}
      title={exercise.name[lang] || exercise.name[altLang]}
      description={`${t(`exercise.cat.${exercise.category}`)} · ${t(`exercise.diff.${exercise.difficulty}`)} · ${t(`exercise.track.${exercise.trackingType}`)}${exercise.isCustom ? ` · ${t('exercise.customTag')}` : ''}`}
      maxWidthClass="sm:max-w-lg"
      footer={
        <div className="flex items-center justify-between gap-2 w-full">
          {exercise.isCustom ? (
            <div className="flex items-center gap-2">
              <Button
                variant="danger"
                size="sm"
                onClick={() => onDelete(exercise)}
                iconStart={<Trash2 className="w-4 h-4" />}
              >
                {t('exercise.deleteCustom')}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onEdit(exercise)}
                iconStart={<Pencil className="w-4 h-4" />}
              >
                {t('exercise.editCustom')}
              </Button>
            </div>
          ) : (
            <span />
          )}
          <Button variant="primary" size="sm" onClick={onClose}>
            {t('common.close')}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Alternate language name + availability */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[var(--text-muted)]">
            {t('exercise.detail.alternateName')}:{' '}
            <span className="font-medium text-[var(--text-primary)]">
              {exercise.name[altLang]}
            </span>
          </span>
          <span
            className={
              available
                ? 'font-semibold text-[var(--success)]'
                : 'font-medium text-[var(--text-muted)]'
            }
          >
            {available
              ? t('exercise.detail.availableNow')
              : t('exercise.detail.missingEquipment')}
          </span>
        </div>

        <CardDivider />

        {/* Instructions */}
        <div className="space-y-1.5">
          <h3 className="text-xs font-semibold text-[var(--text-muted)]">
            {t('exercise.detail.instructions')}
          </h3>
          <p className="text-sm text-[var(--text-primary)] leading-relaxed">
            {exercise.description[lang] || exercise.description[altLang]}
          </p>
        </div>

        <CardDivider />

        {/* Structured specs */}
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
          <div>
            <dt className="text-xs text-[var(--text-muted)]">
              {t('exercise.detail.primaryMuscles')}
            </dt>
            <dd className="mt-0.5 font-medium text-[var(--text-primary)]">{primaryText}</dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">
              {t('exercise.detail.secondaryMuscles')}
            </dt>
            <dd className="mt-0.5 font-medium text-[var(--text-primary)]">{secondaryText}</dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">
              {t('exercise.detail.equipmentRequired')}
            </dt>
            <dd className="mt-0.5 font-medium text-[var(--text-primary)]">{requiredText}</dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">
              {t('exercise.detail.tracking')}
            </dt>
            <dd className="mt-0.5 font-medium text-[var(--text-primary)]">
              {t(`exercise.track.${exercise.trackingType}`)}
            </dd>
          </div>
          {optionalText && (
            <div className="sm:col-span-2">
              <dt className="text-xs text-[var(--text-muted)]">
                {t('exercise.detail.equipmentOptional')}
              </dt>
              <dd className="mt-0.5 font-medium text-[var(--text-primary)]">{optionalText}</dd>
            </div>
          )}
        </dl>
      </div>
    </Modal>
  );
}
