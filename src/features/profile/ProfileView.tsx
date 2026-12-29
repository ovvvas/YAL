import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useAppSettings } from '../../core/context/AppSettingsContext';
import { eventBus } from '../../core/events/eventBus';
import { formatWeight, localizeDigits } from '../../core/utils/format';
import { PageHeader } from '../../shared/layout/PageHeader';
import { Button, Card, CardDivider, SegmentedControl, useToast } from '../../shared/ui';
import { loadChallengeLogs } from '../challenges/storage/challengeRepository';
import { BmiTrendChart } from '../dashboard/components/BmiTrendChart';
import { formatClockMs } from '../timer/engine/formatClock';
import { loadWorkoutLogs } from '../wods/wodRepository';
import {
  cmToInches,
  computeBmi,
  formatCalendarDate,
  getBmiCategory,
  inchesToCm,
  kgToLb,
  lbToKg,
  toLocalDateKey,
  unifyHistoryLogs,
} from './analytics';
import { HistoryDetailModal } from './components/HistoryDetailModal';
import {
  createDefaultProfile,
  deleteWeightEntry,
  loadTimerLogs,
  loadUserProfile,
  loadWeightEntries,
  saveUserProfile,
  upsertWeightEntry,
} from './profileRepository';
import type {
  GenderOption,
  HistoryItemKind,
  UnifiedHistoryItem,
  UserProfile,
  WeeklyGoalMode,
  WeightEntry,
} from './types';

export type ProfileTab = 'profile' | 'weights' | 'history';

export interface ProfileViewProps {
  initialTab?: ProfileTab;
}

export function ProfileView({ initialTab = 'profile' }: ProfileViewProps) {
  const { settings, t } = useAppSettings();
  const { showToast } = useToast();
  const isImperial = settings.unitSystem === 'imperial';

  const [tab, setTab] = useState<ProfileTab>(initialTab);
  const [profile, setProfile] = useState<UserProfile>(() => createDefaultProfile());
  const [weights, setWeights] = useState<WeightEntry[]>([]);
  const [history, setHistory] = useState<UnifiedHistoryItem[]>([]);

  // Form mirror strings so switching units or typing decimals feels smooth
  const [heightInput, setHeightInput] = useState('');
  const [weightInput, setWeightInput] = useState('');
  const [targetWeightInput, setTargetWeightInput] = useState('');

  // Weight log CRUD state
  const [editingWeightId, setEditingWeightId] = useState<string | null>(null);
  const [entryDate, setEntryDate] = useState(() => toLocalDateKey(new Date()));
  const [entryWeight, setEntryWeight] = useState('');
  const [entryNote, setEntryNote] = useState('');

  // History filter state
  const [historyFilter, setHistoryFilter] = useState<'all' | HistoryItemKind>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedHistoryItem, setSelectedHistoryItem] = useState<UnifiedHistoryItem | null>(null);

  const loadAll = useCallback(async () => {
    const [p, w, wods, challenges, timers] = await Promise.all([
      loadUserProfile(),
      loadWeightEntries(),
      loadWorkoutLogs(),
      loadChallengeLogs(),
      loadTimerLogs(),
    ]);
    setProfile(p);
    setWeights(w);
    setHistory(unifyHistoryLogs(wods, challenges, timers));
    setHeightInput(
      p.heightCm !== null ? String(isImperial ? cmToInches(p.heightCm) : p.heightCm) : ''
    );
    setWeightInput(
      p.currentWeightKg !== null
        ? String(isImperial ? kgToLb(p.currentWeightKg) : p.currentWeightKg)
        : ''
    );
    setTargetWeightInput(
      p.targetWeightKg !== null
        ? String(isImperial ? kgToLb(p.targetWeightKg) : p.targetWeightKg)
        : ''
    );
  }, [isImperial]);

  useEffect(() => {
    void loadAll();
    const unsubs = [
      eventBus.on('profile:updated', () => void loadAll()),
      eventBus.on('workout:logged', () => void loadAll()),
      eventBus.on('challenge:completed', () => void loadAll()),
      eventBus.on('timer:logged', () => void loadAll()),
    ];
    return () => unsubs.forEach((u) => u());
  }, [loadAll]);

  const handleSaveProfile = async (e: React.FormEvent) => {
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

    await saveUserProfile({
      ...profile,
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

    await upsertWeightEntry({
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
    await deleteWeightEntry(id);
    if (editingWeightId === id) {
      setEditingWeightId(null);
      setEntryWeight('');
      setEntryNote('');
    }
    showToast(t('profile.weightDeletedToast'), 'info');
  };

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return history.filter((item) => {
      if (historyFilter !== 'all' && item.kind !== historyFilter) return false;
      if (!q) return true;
      const label = item.challengeId
        ? `${t(`challenge.${item.challengeId}.title`)} ${item.challengeId}`
        : item.titleBilingual
          ? `${item.titleBilingual.en} ${item.titleBilingual.fa}`
          : item.timerMode
            ? `${t(`timer.mode.${item.timerMode}`)} ${item.timerMode}`
            : item.kind;
      return label.toLowerCase().includes(q);
    });
  }, [history, historyFilter, searchQuery, t]);

  const latestBmi = computeBmi(profile.currentWeightKg, profile.heightCm);
  const weightUnitLabel = isImperial
    ? settings.language === 'fa'
      ? 'پوند'
      : 'lb'
    : settings.language === 'fa'
      ? 'کیلوگرم'
      : 'kg';
  const heightUnitLabel = isImperial
    ? settings.language === 'fa'
      ? 'اینچ'
      : 'in'
    : settings.language === 'fa'
      ? 'سانتی‌متر'
      : 'cm';

  return (
    <div className="space-y-6">
      <PageHeader title={t('profile.title')} subtitle={t('profile.subtitle')} />

      <SegmentedControl<ProfileTab>
        ariaLabel={t('profile.title')}
        value={tab}
        fullWidth
        onChange={setTab}
        options={[
          { value: 'profile', label: t('profile.tab.profile') },
          { value: 'weights', label: t('profile.tab.weights') },
          { value: 'history', label: t('profile.tab.history') },
        ]}
      />

      {tab === 'profile' && (
        <form onSubmit={(e) => void handleSaveProfile(e)}>
          <Card className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-xs font-medium text-[var(--text-secondary)]">
                <span>{t('profile.displayName')}</span>
                <input
                  type="text"
                  value={profile.displayName}
                  placeholder={t('profile.displayNamePlaceholder')}
                  onChange={(e) => setProfile((p) => ({ ...p, displayName: e.target.value }))}
                  className="yal-focus w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)]"
                />
              </label>

              <label className="space-y-1.5 text-xs font-medium text-[var(--text-secondary)]">
                <span>{t('profile.age')}</span>
                <input
                  type="number"
                  min={10}
                  max={120}
                  value={profile.age ?? ''}
                  onChange={(e) =>
                    setProfile((p) => ({
                      ...p,
                      age: e.target.value ? Number(e.target.value) : null,
                    }))
                  }
                  className="yal-focus w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
                />
              </label>

              <label className="space-y-1.5 text-xs font-medium text-[var(--text-secondary)]">
                <span>{t('profile.gender')}</span>
                <select
                  value={profile.gender}
                  onChange={(e) =>
                    setProfile((p) => ({ ...p, gender: e.target.value as GenderOption }))
                  }
                  className="yal-focus w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)] cursor-pointer"
                >
                  <option value="prefer-not-to-say">{t('profile.gender.prefer-not-to-say')}</option>
                  <option value="female">{t('profile.gender.female')}</option>
                  <option value="male">{t('profile.gender.male')}</option>
                  <option value="other">{t('profile.gender.other')}</option>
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
            </div>

            <label className="block space-y-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <span>{t('profile.fitnessGoal')}</span>
              <input
                type="text"
                value={profile.fitnessGoal}
                placeholder={t('profile.fitnessGoalPlaceholder')}
                onChange={(e) => setProfile((p) => ({ ...p, fitnessGoal: e.target.value }))}
                className="yal-focus w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)]"
              />
            </label>

            <CardDivider />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('profile.weeklyGoalMode')}
                </span>
                <SegmentedControl<WeeklyGoalMode>
                  ariaLabel={t('profile.weeklyGoalMode')}
                  value={profile.weeklyGoalMode}
                  fullWidth
                  onChange={(weeklyGoalMode) => setProfile((p) => ({ ...p, weeklyGoalMode }))}
                  options={[
                    { value: 'minutes', label: t('profile.goalMode.minutes') },
                    { value: 'days', label: t('profile.goalMode.days') },
                  ]}
                />
              </div>

              {profile.weeklyGoalMode === 'minutes' ? (
                <label className="space-y-1.5 text-xs font-medium text-[var(--text-secondary)]">
                  <span>{t('profile.weeklyGoalMinutes')}</span>
                  <input
                    type="number"
                    min={10}
                    max={1500}
                    value={profile.weeklyGoalMinutes}
                    onChange={(e) =>
                      setProfile((p) => ({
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
                    value={profile.weeklyGoalDays}
                    onChange={(e) =>
                      setProfile((p) => ({
                        ...p,
                        weeklyGoalDays: Math.min(7, Math.max(1, Number(e.target.value) || 3)),
                      }))
                    }
                    className="yal-focus w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
                  />
                </label>
              )}
            </div>

            {latestBmi !== null && (
              <div className="pt-2 text-xs text-[var(--text-secondary)] flex flex-wrap items-center gap-2">
                <span>{t('dash.bmiCurrent')}:</span>
                <strong className="font-num text-[var(--text-primary)]">
                  {localizeDigits(latestBmi.toFixed(1), settings.numeralStyle)}
                </strong>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-[var(--accent)]">
                  {t(`dash.bmiCat.${getBmiCategory(latestBmi)}`)}
                </span>
              </div>
            )}

            <Button type="submit" variant="primary" size="lg">
              {t('common.save')}
            </Button>
          </Card>
        </form>
      )}

      {tab === 'weights' && (
        <div className="space-y-5">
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
                <Button
                  type="submit"
                  variant="primary"
                  iconStart={<Plus className="w-4 h-4" />}
                >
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

          {profile.heightCm && weights.length > 0 && (
            <Card className="space-y-3">
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                {t('dash.bmiTitle')}
              </h3>
              <BmiTrendChart entries={weights} heightCm={profile.heightCm} />
              <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                {t('dash.bmiDisclaimer')}
              </p>
            </Card>
          )}

          {weights.length === 0 ? (
            <Card className="py-10 text-center text-sm text-[var(--text-muted)]">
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
                              <span aria-hidden="true" className="text-[var(--text-muted)]">
                                ·
                              </span>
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
      )}

      {tab === 'history' && (
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('history.searchPlaceholder')}
              className="yal-focus w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] ps-10 pe-3 text-sm text-[var(--text-primary)]"
            />
          </div>

          <SegmentedControl<'all' | HistoryItemKind>
            ariaLabel={t('profile.tab.history')}
            value={historyFilter}
            fullWidth
            onChange={setHistoryFilter}
            options={[
              { value: 'all', label: t('history.filter.all') },
              { value: 'wod', label: t('history.filter.wod') },
              { value: 'quick', label: t('history.filter.quick') },
              { value: 'challenge', label: t('history.filter.challenge') },
              { value: 'timer', label: t('history.filter.timer') },
            ]}
          />

          {filteredHistory.length === 0 ? (
            <Card className="py-10 text-center text-sm text-[var(--text-muted)]">
              {t('history.empty')}
            </Card>
          ) : (
            <Card padding="none" className="overflow-hidden">
              {filteredHistory.map((item, idx) => {
                const title = item.challengeId
                  ? t(`challenge.${item.challengeId}.title`)
                  : item.titleBilingual
                    ? item.titleBilingual[settings.language]
                    : item.timerMode
                      ? t(`timer.mode.${item.timerMode}`)
                      : t(`history.kind.${item.kind}`);

                return (
                  <div key={item.id}>
                    {idx > 0 && <CardDivider />}
                    <button
                      type="button"
                      onClick={() => setSelectedHistoryItem(item)}
                      className="yal-focus w-full px-5 py-3.5 flex items-center justify-between gap-4 text-start hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                          {title}
                        </div>
                        <div className="text-xs text-[var(--text-muted)] mt-0.5 flex items-center gap-2">
                          <span>{t(`history.kind.${item.kind}`)}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {formatCalendarDate(
                              item.endedAt,
                              settings.language,
                              settings.numeralStyle
                            )}
                          </span>
                        </div>
                      </div>
                      <div className="text-end shrink-0">
                        {item.totalElapsedMs > 0 && (
                          <div dir="ltr" className="font-num text-sm font-semibold text-[var(--text-primary)]">
                            {formatClockMs(item.totalElapsedMs, settings.numeralStyle, {
                              showTenths: true,
                            })}
                          </div>
                        )}
                        {item.totalReps > 0 && (
                          <div className="font-num text-xs text-[var(--text-muted)]">
                            {localizeDigits(item.totalReps, settings.numeralStyle)}{' '}
                            {t('challenges.repsUnit')}
                          </div>
                        )}
                      </div>
                    </button>
                  </div>
                );
              })}
            </Card>
          )}
        </div>
      )}

      <HistoryDetailModal
        item={selectedHistoryItem}
        onClose={() => setSelectedHistoryItem(null)}
      />
    </div>
  );
}
