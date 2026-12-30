import { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useAppSettings } from '../../../core/context/AppSettingsContext';
import { formatWeight, localizeDigits } from '../../../core/utils/format';
import { Button, Card, CardDivider, SegmentedControl, useToast } from '../../../shared/ui';
import {
  cmToInches,
  computeBmi,
  formatCalendarDate,
  getBmiCategory,
  inchesToCm,
  kgToLb,
  lbToKg,
  toLocalDateKey,
} from '../analytics';
import {
  calculateBmrMifflinStJeor,
  calculateTdee,
  getWeightUnitShort,
} from '../metricsCalculator';
import type {
  ActivityLevel,
  GenderOption,
  UserProfile,
  WeeklyGoalMode,
  WeightEntry,
} from '../types';

export interface BodyProfilePanelProps {
  profile: UserProfile;
  weights: readonly WeightEntry[];
  onSaveProfile: (next: UserProfile) => Promise<void>;
  onUpsertWeight: (entry: WeightEntry) => Promise<void>;
  onDeleteWeight: (id: string) => Promise<void>;
}

const ACTIVITY_LEVELS: readonly ActivityLevel[] = [
  'sedentary',
  'light',
  'moderate',
  'active',
  'very_active',
];

export function BodyProfilePanel({
  profile,
  weights,
  onSaveProfile,
  onUpsertWeight,
  onDeleteWeight,
}: BodyProfilePanelProps) {
  const { settings, t } = useAppSettings();
  const { showToast } = useToast();
  const isImperial = settings.unitSystem === 'imperial';

  const [draft, setDraft] = useState<UserProfile>(profile);
  const [heightInput, setHeightInput] = useState('');
  const [weightInput, setWeightInput] = useState('');
  const [targetWeightInput, setTargetWeightInput] = useState('');

  // Weigh-in CRUD state
  const [editingWeightId, setEditingWeightId] = useState<string | null>(null);
  const [entryDate, setEntryDate] = useState(() => toLocalDateKey(new Date()));
  const [entryWeight, setEntryWeight] = useState('');
  const [entryNote, setEntryNote] = useState('');

  useEffect(() => {
    setDraft(profile);
    setHeightInput(
      profile.heightCm !== null
        ? String(isImperial ? cmToInches(profile.heightCm) : profile.heightCm)
        : ''
    );
    setWeightInput(
      profile.currentWeightKg !== null
        ? String(isImperial ? kgToLb(profile.currentWeightKg) : profile.currentWeightKg)
        : ''
    );
    setTargetWeightInput(
      profile.targetWeightKg !== null
        ? String(isImperial ? kgToLb(profile.targetWeightKg) : profile.targetWeightKg)
        : ''
    );
  }, [profile, isImperial]);

  const weightUnitLabel = getWeightUnitShort(settings.unitSystem, settings.language);
  const heightUnitLabel = isImperial
    ? settings.language === 'fa'
      ? 'اینچ'
      : 'in'
    : settings.language === 'fa'
      ? 'سانتی‌متر'
      : 'cm';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedHeight = Number(heightInput);
    const parsedWeight = Number(weightInput);
    const parsedTarget = Number(targetWeightInput);

    const nextHeightCm =
      heightInput.trim() && Number.isFinite(parsedHeight) && parsedHeight > 0
        ? isImperial
          ? inchesToCm(parsedHeight)
          : Math.round(parsedHeight * 10) / 10
        : null;
    const nextWeightKg =
      weightInput.trim() && Number.isFinite(parsedWeight) && parsedWeight > 0
        ? isImperial
          ? lbToKg(parsedWeight)
          : Math.round(parsedWeight * 10) / 10
        : null;
    const nextTargetKg =
      targetWeightInput.trim() && Number.isFinite(parsedTarget) && parsedTarget > 0
        ? isImperial
          ? lbToKg(parsedTarget)
          : Math.round(parsedTarget * 10) / 10
        : null;

    await onSaveProfile({
      ...draft,
      heightCm: nextHeightCm,
      currentWeightKg: nextWeightKg,
      targetWeightKg: nextTargetKg,
    });
    showToast(t('profile.savedToast'), 'success');
  };

  const handleSubmitWeight = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(entryWeight);
    if (!Number.isFinite(num) || num <= 0) return;
    const weightKg = isImperial ? lbToKg(num) : Math.round(num * 10) / 10;

    await onUpsertWeight({
      id: editingWeightId ?? `wt-${Date.now()}`,
      dateKey: entryDate || toLocalDateKey(new Date()),
      weightKg,
      note: entryNote.trim() || undefined,
      createdAt: new Date().toISOString(),
    });
    setEditingWeightId(null);
    setEntryWeight('');
    setEntryNote('');
    setEntryDate(toLocalDateKey(new Date()));
    showToast(t('profile.weightSavedToast'), 'success');
  };

  const handleEditWeight = (item: WeightEntry) => {
    setEditingWeightId(item.id);
    setEntryDate(item.dateKey);
    setEntryWeight(String(isImperial ? kgToLb(item.weightKg) : item.weightKg));
    setEntryNote(item.note ?? '');
  };

  const handleDeleteWeight = async (id: string) => {
    await onDeleteWeight(id);
    if (editingWeightId === id) {
      setEditingWeightId(null);
      setEntryWeight('');
      setEntryNote('');
    }
    showToast(t('profile.weightDeletedToast'), 'info');
  };

  const previewBmi = computeBmi(profile.currentWeightKg, profile.heightCm);
  const previewBmr = calculateBmrMifflinStJeor({
    weightKg: profile.currentWeightKg,
    heightCm: profile.heightCm,
    age: profile.age,
    gender: profile.gender,
  });
  const previewTdee = calculateTdee(previewBmr, profile.activityLevel);

  return (
    <div className="space-y-6">
      <form onSubmit={(e) => void handleSave(e)}>
        <Card className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <span>{t('profile.displayName')}</span>
              <input
                type="text"
                value={draft.displayName}
                placeholder={t('profile.displayNamePlaceholder')}
                onChange={(e) => setDraft((p) => ({ ...p, displayName: e.target.value }))}
                className="yal-focus w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)]"
              />
            </label>

            <label className="space-y-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <span>{t('profile.age')}</span>
              <input
                type="number"
                min={10}
                max={120}
                value={draft.age ?? ''}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, age: e.target.value ? Number(e.target.value) : null }))
                }
                className="yal-focus w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
              />
            </label>

            <label className="space-y-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <span>{t('profile.gender')}</span>
              <select
                value={draft.gender}
                onChange={(e) => setDraft((p) => ({ ...p, gender: e.target.value as GenderOption }))}
                className="yal-focus w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)] cursor-pointer"
              >
                <option value="prefer-not-to-say">{t('profile.gender.prefer-not-to-say')}</option>
                <option value="female">{t('profile.gender.female')}</option>
                <option value="male">{t('profile.gender.male')}</option>
                <option value="other">{t('profile.gender.other')}</option>
              </select>
            </label>

            <label className="space-y-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <span>{t('analytics.activityLevel')}</span>
              <select
                value={draft.activityLevel ?? 'moderate'}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, activityLevel: e.target.value as ActivityLevel }))
                }
                className="yal-focus w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)] cursor-pointer"
              >
                {ACTIVITY_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {t(`analytics.activity.${lvl}`)}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <span>
                {t('profile.height')} ({heightUnitLabel})
              </span>
              <input
                type="number"
                step="0.1"
                min={1}
                value={heightInput}
                onChange={(e) => setHeightInput(e.target.value)}
                className="yal-focus w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
              />
            </label>

            <label className="space-y-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <span>
                {t('profile.currentWeight')} ({weightUnitLabel})
              </span>
              <input
                type="number"
                step="0.1"
                min={1}
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
                className="yal-focus w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
              />
            </label>

            <label className="space-y-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <span>
                {t('profile.targetWeight')} ({weightUnitLabel})
              </span>
              <input
                type="number"
                step="0.1"
                min={1}
                value={targetWeightInput}
                onChange={(e) => setTargetWeightInput(e.target.value)}
                className="yal-focus w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
              />
            </label>

            <label className="space-y-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <span>{t('profile.fitnessGoal')}</span>
              <input
                type="text"
                value={draft.fitnessGoal}
                placeholder={t('profile.fitnessGoalPlaceholder')}
                onChange={(e) => setDraft((p) => ({ ...p, fitnessGoal: e.target.value }))}
                className="yal-focus w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)]"
              />
            </label>
          </div>

          <CardDivider />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                {t('profile.weeklyGoalMode')}
              </span>
              <SegmentedControl<WeeklyGoalMode>
                ariaLabel={t('profile.weeklyGoalMode')}
                value={draft.weeklyGoalMode}
                fullWidth
                onChange={(weeklyGoalMode) => setDraft((p) => ({ ...p, weeklyGoalMode }))}
                options={[
                  { value: 'minutes', label: t('profile.goalMode.minutes') },
                  { value: 'days', label: t('profile.goalMode.days') },
                ]}
              />
            </div>

            {draft.weeklyGoalMode === 'minutes' ? (
              <label className="space-y-1.5 text-xs font-medium text-[var(--text-secondary)]">
                <span>{t('profile.weeklyGoalMinutes')}</span>
                <input
                  type="number"
                  min={10}
                  max={1500}
                  value={draft.weeklyGoalMinutes}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      weeklyGoalMinutes: Math.max(10, Number(e.target.value) || 60),
                    }))
                  }
                  className="yal-focus w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
                />
              </label>
            ) : (
              <label className="space-y-1.5 text-xs font-medium text-[var(--text-secondary)]">
                <span>{t('profile.weeklyGoalDays')}</span>
                <input
                  type="number"
                  min={1}
                  max={7}
                  value={draft.weeklyGoalDays}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      weeklyGoalDays: Math.min(7, Math.max(1, Number(e.target.value) || 3)),
                    }))
                  }
                  className="yal-focus w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
                />
              </label>
            )}
          </div>

          {(previewBmi !== null || previewBmr.value !== null || previewTdee.value !== null) && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl bg-[var(--bg-surface-muted)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
              {previewBmi !== null && (
                <span>
                  BMI:{' '}
                  <strong className="font-num text-[var(--text-primary)]">
                    {localizeDigits(previewBmi.toFixed(1), settings.numeralStyle)}
                  </strong>{' '}
                  <span className="text-[var(--accent)]">
                    ({t(`dash.bmiCat.${getBmiCategory(previewBmi)}`)})
                  </span>
                </span>
              )}
              {previewBmr.value !== null && (
                <span>
                  BMR:{' '}
                  <strong className="font-num text-[var(--text-primary)]">
                    {localizeDigits(previewBmr.value, settings.numeralStyle)} kcal
                  </strong>
                </span>
              )}
              {previewTdee.value !== null && (
                <span>
                  TDEE:{' '}
                  <strong className="font-num text-[var(--text-primary)]">
                    {localizeDigits(previewTdee.value, settings.numeralStyle)} kcal
                  </strong>
                </span>
              )}
            </div>
          )}

          <Button type="submit" variant="primary" size="lg">
            {t('common.save')}
          </Button>
        </Card>
      </form>

      {/* Weight log CRUD */}
      <form onSubmit={(e) => void handleSubmitWeight(e)}>
        <Card className="space-y-4">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {editingWeightId ? t('profile.weightEditTitle') : t('profile.weightAddTitle')}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs text-[var(--text-secondary)]">
              <span>{t('profile.weightDate')}</span>
              <input
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                required
                className="yal-focus w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
              />
            </label>
            <label className="space-y-1 text-xs text-[var(--text-secondary)]">
              <span>
                {t('dash.bmiWeightLabel')} ({weightUnitLabel})
              </span>
              <input
                type="number"
                step="0.1"
                min={1}
                required
                value={entryWeight}
                onChange={(e) => setEntryWeight(e.target.value)}
                className="yal-focus w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
              />
            </label>
            <label className="space-y-1 text-xs text-[var(--text-secondary)]">
              <span>{t('profile.weightNote')}</span>
              <input
                type="text"
                value={entryNote}
                placeholder={t('profile.weightNotePlaceholder')}
                onChange={(e) => setEntryNote(e.target.value)}
                className="yal-focus w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)]"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button type="submit" variant="primary" iconStart={<Plus className="w-4 h-4" />}>
              {editingWeightId ? t('profile.weightUpdate') : t('profile.weightAdd')}
            </Button>
            {editingWeightId && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setEditingWeightId(null);
                  setEntryWeight('');
                  setEntryNote('');
                }}
              >
                {t('common.cancel')}
              </Button>
            )}
          </div>
        </Card>
      </form>

      {weights.length === 0 ? (
        <Card className="py-8 text-center text-sm text-[var(--text-muted)]">
          {t('profile.weightEmpty')}
        </Card>
      ) : (
        <Card padding="none" className="overflow-hidden">
          {[...weights].reverse().map((item, idx) => {
            const bmi = computeBmi(item.weightKg, profile.heightCm);
            return (
              <div key={item.id}>
                {idx > 0 && <CardDivider />}
                <div className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                      <span className="font-num">
                        {formatWeight(
                          item.weightKg,
                          settings.unitSystem,
                          settings.numeralStyle,
                          settings.language
                        )}
                      </span>
                      {bmi !== null && (
                        <>
                          <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                          <span className="font-num text-xs font-medium text-[var(--accent)]">
                            {localizeDigits(bmi.toFixed(1), settings.numeralStyle)} BMI
                          </span>
                        </>
                      )}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] mt-0.5">
                      {formatCalendarDate(item.dateKey, settings.language, settings.numeralStyle)}
                      {item.note ? ` · ${item.note}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEditWeight(item)}
                      aria-label={t('profile.edit')}
                      className="yal-focus min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteWeight(item.id)}
                      aria-label={t('profile.delete')}
                      className="yal-focus min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </Card>
      )}
    </div>
  );
}
