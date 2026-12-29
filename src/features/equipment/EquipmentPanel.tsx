import { useAppSettings } from '../../core/context/AppSettingsContext';
import { localizeDigits } from '../../core/utils/format';
import { Button, Card, CardDivider, Toggle, useToast } from '../../shared/ui';
import type { Exercise } from '../exercises/types';
import { CORE_EQUIPMENT } from './catalog';
import type { EquipmentId, EquipmentPresetId, EquipmentProfile } from './types';

interface EquipmentPanelProps {
  profile: EquipmentProfile;
  allExercises: readonly Exercise[];
  onToggleItem: (id: EquipmentId, owned: boolean) => void;
  onUpdateNote: (id: EquipmentId, note: string) => void;
  onApplyPreset: (presetId: EquipmentPresetId) => void;
}

export function EquipmentPanel({
  profile,
  allExercises,
  onToggleItem,
  onUpdateNote,
  onApplyPreset,
}: EquipmentPanelProps) {
  const { settings, t } = useAppSettings();
  const { showToast } = useToast();

  const lang = settings.language;
  const altLang = lang === 'fa' ? 'en' : 'fa';

  const ownedCount = CORE_EQUIPMENT.filter((item) => profile.items[item.id]?.owned).length;
  const bwCount = allExercises.filter((ex) => ex.equipmentRequired.length === 0).length;

  const handlePreset = (presetId: EquipmentPresetId) => {
    onApplyPreset(presetId);
    showToast(t('equipment.presetApplied'), 'success');
  };

  return (
    <div className="space-y-5">
      {/* Quick profile presets + summary */}
      <Card padding="md" className="space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {t('equipment.title')}
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 font-num">
              {t('equipment.summary', {
                owned: localizeDigits(ownedCount, settings.numeralStyle),
                total: localizeDigits(CORE_EQUIPMENT.length, settings.numeralStyle),
              })}
            </p>
          </div>
          <span className="text-xs text-[var(--text-muted)]">{t('equipment.presetsLabel')}</span>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => handlePreset('travel')}>
            {t('equipment.presetTravel')}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => handlePreset('minimal')}>
            {t('equipment.presetMinimal')}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => handlePreset('full')}>
            {t('equipment.presetFull')}
          </Button>
        </div>
      </Card>

      {/* Bodyweight always-available row */}
      <Card padding="md" muted>
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              {t('equipment.bodyweightTitle')}
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t('equipment.bodyweightSubtitle')} ·{' '}
              <span className="font-num">
                {t('equipment.exerciseCount', {
                  count: localizeDigits(bwCount, settings.numeralStyle),
                })}
              </span>
            </p>
          </div>
          <span className="text-xs font-semibold text-[var(--success)] shrink-0">
            {t('common.active')}
          </span>
        </div>
      </Card>

      {/* 12 Core equipment items grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {CORE_EQUIPMENT.map((item) => {
          const itemState = profile.items[item.id] ?? { owned: false };
          const mappedCount = allExercises.filter((ex) =>
            ex.equipmentRequired.includes(item.id)
          ).length;

          return (
            <Card key={item.id} padding="none" className="overflow-hidden">
              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-base font-medium text-[var(--text-primary)] truncate">
                    {item.name[lang]}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 flex flex-wrap items-center gap-x-1.5">
                    <span>{item.name[altLang]}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-num">
                      {t('equipment.exerciseCount', {
                        count: localizeDigits(mappedCount, settings.numeralStyle),
                      })}
                    </span>
                  </p>
                </div>

                <Toggle
                  checked={itemState.owned}
                  onChange={(owned) => onToggleItem(item.id, owned)}
                  ariaLabel={item.name[lang]}
                />
              </div>

              {itemState.owned && (
                <>
                  <CardDivider />
                  <div className="px-4 py-3 bg-[var(--bg-surface-muted)]/60">
                    <label
                      htmlFor={`eq-note-${item.id}`}
                      className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
                    >
                      {t('equipment.noteLabel')}
                    </label>
                    <input
                      id={`eq-note-${item.id}`}
                      type="text"
                      value={itemState.note ?? ''}
                      onChange={(e) => onUpdateNote(item.id, e.target.value)}
                      placeholder={item.notePlaceholder[lang]}
                      className="yal-focus w-full min-h-[38px] px-3 rounded-[9px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/70"
                    />
                  </div>
                </>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
