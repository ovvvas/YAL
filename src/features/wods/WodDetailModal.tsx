import { Bookmark, Play } from 'lucide-react';
import { useAppSettings } from '../../core/context/AppSettingsContext';
import { localizeDigits } from '../../core/utils/format';
import { Button, CardDivider, Modal } from '../../shared/ui';
import { EQUIPMENT_BY_ID } from '../equipment/catalog';
import type { Exercise } from '../exercises/types';
import { isWodCompatible } from './wodService';
import type { Wod } from './types';

interface WodDetailModalProps {
  wod: Wod | null;
  exercisesById: ReadonlyMap<string, Exercise>;
  ownedEquipmentIds: ReadonlySet<string>;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onStart: (wod: Wod) => void;
  onClose: () => void;
}

export function WodDetailModal({
  wod,
  exercisesById,
  ownedEquipmentIds,
  isFavorite,
  onToggleFavorite,
  onStart,
  onClose,
}: WodDetailModalProps) {
  const { settings, t } = useAppSettings();
  if (!wod) return null;

  const lang = settings.language;
  const compatible = isWodCompatible(wod, ownedEquipmentIds);

  const equipmentText =
    wod.equipmentNeeded.length === 0
      ? t('wod.bodyweightOnly')
      : wod.equipmentNeeded
          .map((id) => EQUIPMENT_BY_ID[id]?.name[lang] ?? id)
          .join(' · ');

  return (
    <Modal
      open={Boolean(wod)}
      onClose={onClose}
      title={wod.title[lang]}
      description={`${t(`wod.cat.${wod.category}`)} · ${t(`wod.fmt.${wod.format}`)} · ${t(`wod.diff.${wod.difficulty}`)} · ${t('wod.minutesShort', { m: localizeDigits(wod.estimatedMinutes, settings.numeralStyle) })}`}
      maxWidthClass="sm:max-w-lg"
      footer={
        <div className="flex items-center justify-between gap-2 w-full">
          <button
            type="button"
            onClick={() => onToggleFavorite(wod.id)}
            aria-label={isFavorite ? t('wod.favoriteRemove') : t('wod.favoriteAdd')}
            className="yal-focus min-h-[44px] px-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-sm font-medium text-[var(--text-primary)] inline-flex items-center gap-2 cursor-pointer"
          >
            <Bookmark
              className="w-4 h-4"
              fill={isFavorite ? 'var(--accent)' : 'none'}
              style={isFavorite ? { color: 'var(--accent)' } : undefined}
            />
            <span className="hidden sm:inline">
              {isFavorite ? t('wod.favoriteRemove') : t('wod.favoriteAdd')}
            </span>
          </button>

          <Button
            variant="primary"
            onClick={() => onStart(wod)}
            iconStart={<Play className="w-4 h-4" />}
          >
            {t('wod.startWorkout')}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {wod.description && (
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            {wod.description[lang]}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[var(--text-muted)]">
            {t('wod.equipmentTitle')}:{' '}
            <strong className="font-medium text-[var(--text-primary)]">{equipmentText}</strong>
          </span>
          <span
            className={
              compatible
                ? 'font-semibold text-[var(--success)]'
                : 'font-medium text-[var(--text-muted)]'
            }
          >
            {compatible ? t('wod.readyToStart') : t('wod.missingGear')}
          </span>
        </div>

        <CardDivider />

        {/* Movements list */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[var(--text-muted)]">
              {t('wod.movementsTitle')}
            </h3>
            {(wod.roundsLabel || wod.timeCapMinutes) && (
              <span className="text-xs text-[var(--text-muted)] font-num">
                {wod.roundsLabel ? wod.roundsLabel[lang] : ''}
                {wod.roundsLabel && wod.timeCapMinutes ? ' · ' : ''}
                {wod.timeCapMinutes
                  ? t('wod.timeCap', {
                      m: localizeDigits(wod.timeCapMinutes, settings.numeralStyle),
                    })
                  : ''}
              </span>
            )}
          </div>

          <ul className="divide-y divide-[var(--border-subtle)] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            {wod.blocks.map((block, idx) => {
              const ex = exercisesById.get(block.exerciseId);
              const prescription = block.reps
                ? typeof block.reps === 'number'
                  ? t('wod.repsLabel', {
                      n: localizeDigits(block.reps, settings.numeralStyle),
                    })
                  : localizeDigits(block.reps, settings.numeralStyle)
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
                  className="px-4 py-2.5 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--text-primary)] truncate">
                      {ex ? ex.name[lang] : block.exerciseId}
                    </p>
                    {block.notes && (
                      <p className="text-xs text-[var(--text-muted)]">{block.notes[lang]}</p>
                    )}
                  </div>
                  <span className="font-num font-semibold text-xs text-[var(--text-secondary)] shrink-0">
                    {prescription}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Scaling options */}
        {(wod.scalingOptions?.beginner || wod.scalingOptions?.intermediate) && (
          <>
            <CardDivider />
            <div className="space-y-1.5 text-xs">
              <h3 className="font-semibold text-[var(--text-muted)]">{t('wod.scalingTitle')}</h3>
              {wod.scalingOptions.beginner && (
                <p className="text-[var(--text-secondary)]">
                  <strong className="font-medium text-[var(--text-primary)]">
                    {t('wod.scalingBeginner')}:
                  </strong>{' '}
                  {wod.scalingOptions.beginner}
                </p>
              )}
              {wod.scalingOptions.intermediate && (
                <p className="text-[var(--text-secondary)]">
                  <strong className="font-medium text-[var(--text-primary)]">
                    {t('wod.scalingIntermediate')}:
                  </strong>{' '}
                  {wod.scalingOptions.intermediate}
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
