import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Dumbbell,
  Flame,
  Plus,
  Search,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useAppSettings } from '../../core/context/AppSettingsContext';
import { eventBus } from '../../core/events/eventBus';
import { formatNumber, localizeDigits } from '../../core/utils/format';
import { PageHeader } from '../../shared/layout/PageHeader';
import { Button, Card, CardDivider, Modal, SegmentedControl, useToast } from '../../shared/ui';
import { loadChallengeLogs } from '../challenges/storage/challengeRepository';
import { loadAllExercises, MUSCLE_GROUPS, type Exercise, type MuscleGroup } from '../exercises';
import { formatClockMs } from '../timer/engine/formatClock';
import { loadWorkoutLogs } from '../wods/wodRepository';
import {
  computeChallengeStats,
  formatCalendarDate,
  toLocalDateKey,
  unifyHistoryLogs,
} from './analytics';
import {
  ConsistencyHeatmap,
  GoalProgressRing,
  StrengthProgressionChart,
  WeeklyVolumeBarChart,
  WeightBmiLineChart,
} from './components/AnalyticsCharts';
import { BodyProfilePanel } from './components/BodyProfilePanel';
import { GoalManager } from './components/GoalManager';
import { HistoryDetailModal } from './components/HistoryDetailModal';
import {
  buildConsistencyHeatmap,
  buildStrengthProgressionSeries,
  buildWeeklyVolumeSeries,
  buildWeightBmiSeries,
  calculateConsistencyStats,
  computeBodyMetricsSummary,
  computeSessionSummaryStats,
  convertWeightForDisplay,
  convertWeightToKg,
  estimateOneRepMaxEpley,
  evaluateGoalProgress,
  filterHistoryItems,
  getWeightUnitShort,
} from './metricsCalculator';
import {
  createDefaultProfile,
  deleteStrengthLog,
  deleteTypedGoal,
  deleteWeightEntry,
  loadStrengthLogs,
  loadTimerLogs,
  loadTypedGoals,
  loadUserProfile,
  loadWeightEntries,
  saveUserProfile,
  upsertStrengthLog,
  upsertTypedGoal,
  upsertWeightEntry,
} from './profileRepository';
import type {
  HistoryItemKind,
  MissingMetricField,
  ProgressRange,
  StrengthLogEntry,
  TypedGoal,
  UnifiedHistoryItem,
  UserProfile,
  WeightEntry,
} from './types';

export type ProfileTab = 'overview' | 'charts' | 'goals' | 'history' | 'profile' | 'weights';

type ResolvedTab = 'overview' | 'charts' | 'goals' | 'history' | 'profile';

export interface ProfileViewProps {
  initialTab?: ProfileTab;
}

const TIME_RANGES: readonly ProgressRange[] = ['7d', '30d', '90d', '6m', '1y', 'all'];

export function ProfileView({ initialTab = 'overview' }: ProfileViewProps) {
  const { settings, t } = useAppSettings();
  const { showToast } = useToast();
  const weightUnit = getWeightUnitShort(settings.unitSystem, settings.language);

  const [tab, setTab] = useState<ResolvedTab>(initialTab === 'weights' ? 'profile' : initialTab);
  const [range, setRange] = useState<ProgressRange>('30d');

  const [profile, setProfile] = useState<UserProfile>(() => createDefaultProfile());
  const [weights, setWeights] = useState<WeightEntry[]>([]);
  const [goals, setGoals] = useState<TypedGoal[]>([]);
  const [strengthLogs, setStrengthLogs] = useState<StrengthLogEntry[]>([]);
  const [history, setHistory] = useState<UnifiedHistoryItem[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [fastestRecords, setFastestRecords] = useState<{
    deckOfPainMs: number | null;
    fiveHundredMs: number | null;
    persianPushUpMs: number | null;
  }>({ deckOfPainMs: null, fiveHundredMs: null, persianPushUpMs: null });

  // Charts tab controls
  const [selectedExerciseId, setSelectedExerciseId] = useState('');
  const [volumeMuscleFilter, setVolumeMuscleFilter] = useState<'all' | MuscleGroup>('all');

  // Strength log modal state
  const [strengthModalOpen, setStrengthModalOpen] = useState(false);
  const [logExId, setLogExId] = useState('');
  const [logDate, setLogDate] = useState(() => toLocalDateKey(new Date()));
  const [logSets, setLogSets] = useState('3');
  const [logReps, setLogReps] = useState('8');
  const [logWeight, setLogWeight] = useState('');
  const [logNote, setLogNote] = useState('');

  // History filter state
  const [historyRange, setHistoryRange] = useState<ProgressRange>('all');
  const [historyFilter, setHistoryFilter] = useState<'all' | HistoryItemKind>('all');
  const [historyMuscleFilter, setHistoryMuscleFilter] = useState<'all' | MuscleGroup>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedHistoryItem, setSelectedHistoryItem] = useState<UnifiedHistoryItem | null>(null);

  const loadAll = useCallback(async () => {
    const [p, w, s, wods, challenges, timers, exList] = await Promise.all([
      loadUserProfile(),
      loadWeightEntries(),
      loadStrengthLogs(),
      loadWorkoutLogs(),
      loadChallengeLogs(),
      loadTimerLogs(),
      loadAllExercises(),
    ]);
    const g = await loadTypedGoals(p);
    const challengeStats = computeChallengeStats(challenges);

    setProfile(p);
    setWeights(w);
    setGoals(g);
    setStrengthLogs(s);
    setHistory(unifyHistoryLogs(wods, challenges, timers));
    setExercises(exList);
    setFastestRecords({
      deckOfPainMs: challengeStats.fastestDeckOfPainMs,
      fiveHundredMs: challengeStats.fastestFiveHundredMs,
      persianPushUpMs: challengeStats.fastestPersianPushUpMs,
    });

    if (!selectedExerciseId) {
      const fromLogs = s[s.length - 1]?.exerciseId;
      const fallback = exList[0]?.id ?? '';
      setSelectedExerciseId(fromLogs || fallback);
    }
    if (!logExId && exList[0]) {
      setLogExId(exList[0].id);
    }
  }, [logExId, selectedExerciseId]);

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

  const resolveHistoryTitle = useCallback(
    (item: UnifiedHistoryItem): string => {
      if (item.challengeId) return t(`challenge.${item.challengeId}.title`);
      if (item.titleBilingual) return item.titleBilingual[settings.language];
      if (item.timerMode) return t(`timer.mode.${item.timerMode}`);
      return t(`history.kind.${item.kind}`);
    },
    [settings.language, t]
  );

  // Memoized analytics computations
  const consistencyStats = useMemo(
    () => calculateConsistencyStats(history, strengthLogs, profile.weeklyGoalDays, settings.language),
    [history, strengthLogs, profile.weeklyGoalDays, settings.language]
  );

  const summary = useMemo(
    () => computeBodyMetricsSummary(profile, history, strengthLogs, settings.language),
    [profile, history, strengthLogs, settings.language]
  );

  const goalSnapshots = useMemo(
    () =>
      goals.map((goal) =>
        evaluateGoalProgress(goal, {
          profile,
          weightEntries: weights,
          strengthLogs,
          historyItems: history,
          consistency: consistencyStats,
          lang: settings.language,
        })
      ),
    [goals, profile, weights, strengthLogs, history, consistencyStats, settings.language]
  );

  const weightBmiSeries = useMemo(
    () => buildWeightBmiSeries(weights, profile.heightCm, range, settings.unitSystem),
    [weights, profile.heightCm, range, settings.unitSystem]
  );

  const loggedExerciseOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: { fa: string; en: string } }>();
    for (const log of strengthLogs) {
      map.set(log.exerciseId, { id: log.exerciseId, name: log.exerciseName });
    }
    if (map.size === 0) {
      for (const ex of exercises.slice(0, 20)) {
        map.set(ex.id, { id: ex.id, name: ex.name });
      }
    }
    return [...map.values()];
  }, [strengthLogs, exercises]);

  const activeExerciseId =
    selectedExerciseId && loggedExerciseOptions.some((o) => o.id === selectedExerciseId)
      ? selectedExerciseId
      : (loggedExerciseOptions[0]?.id ?? '');

  const strengthSeries = useMemo(
    () =>
      activeExerciseId
        ? buildStrengthProgressionSeries(strengthLogs, activeExerciseId, range, settings.unitSystem)
        : [],
    [strengthLogs, activeExerciseId, range, settings.unitSystem]
  );

  const weeklyVolumeSeries = useMemo(
    () =>
      buildWeeklyVolumeSeries(
        strengthLogs,
        range,
        settings.unitSystem,
        settings.language,
        settings.numeralStyle,
        volumeMuscleFilter
      ),
    [strengthLogs, range, settings.unitSystem, settings.language, settings.numeralStyle, volumeMuscleFilter]
  );

  const heatmapWeeks = 16;
  const heatmapCells = useMemo(
    () => buildConsistencyHeatmap(history, strengthLogs, heatmapWeeks, settings.language),
    [history, strengthLogs, settings.language]
  );

  const filteredHistory = useMemo(
    () =>
      filterHistoryItems(history, {
        range: historyRange,
        kind: historyFilter,
        muscleGroup: historyMuscleFilter,
        query: searchQuery,
        strengthLogs,
        resolveTitle: resolveHistoryTitle,
      }),
    [history, historyRange, historyFilter, historyMuscleFilter, searchQuery, strengthLogs, resolveHistoryTitle]
  );

  const handleSaveStrengthLog = async (e: React.FormEvent) => {
    e.preventDefault();
    const sets = Math.max(1, Math.floor(Number(logSets)));
    const reps = Math.max(1, Math.floor(Number(logReps)));
    const rawWeight = Number(logWeight);
    const ex = exercises.find((x) => x.id === logExId);
    if (!ex || !Number.isFinite(rawWeight) || rawWeight <= 0) return;

    const weightKg = convertWeightToKg(rawWeight, settings.unitSystem);
    const muscleGroup: MuscleGroup = ex.primaryMuscles[0] ?? 'full-body';

    await upsertStrengthLog({
      id: `str-${Date.now()}`,
      dateKey: logDate || toLocalDateKey(new Date()),
      exerciseId: ex.id,
      exerciseName: ex.name,
      muscleGroup,
      sets,
      reps,
      weightKg,
      note: logNote.trim() || undefined,
      createdAt: new Date().toISOString(),
    });

    setSelectedExerciseId(ex.id);
    setLogWeight('');
    setLogNote('');
    setStrengthModalOpen(false);
    showToast(t('analytics.strengthSavedToast'), 'success');
  };

  const handleDeleteStrengthLog = async (id: string) => {
    await deleteStrengthLog(id);
    showToast(t('analytics.strengthDeletedToast'), 'info');
  };

  const preview1Rm = useMemo(() => {
    const w = Number(logWeight);
    const r = Number(logReps);
    if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(r) || r <= 0) return null;
    return estimateOneRepMaxEpley(w, r);
  }, [logWeight, logReps]);

  const targetWeightDisplay =
    profile.targetWeightKg && profile.targetWeightKg > 0
      ? convertWeightForDisplay(profile.targetWeightKg, settings.unitSystem)
      : null;

  const missingText = (fields: readonly MissingMetricField[]) =>
    fields.map((f) => t(`analytics.missing.${f}`)).join(', ');

  return (
    <div className="space-y-6">
      <PageHeader title={t('analytics.dashboardTitle')} subtitle={t('analytics.dashboardSubtitle')} />

      <div className="overflow-x-auto pb-1">
        <SegmentedControl<ResolvedTab>
          ariaLabel={t('analytics.dashboardTitle')}
          value={tab}
          fullWidth
          onChange={setTab}
          options={[
            { value: 'overview', label: t('analytics.tab.overview') },
            { value: 'charts', label: t('analytics.tab.charts') },
            { value: 'goals', label: t('analytics.tab.goals') },
            { value: 'history', label: t('profile.tab.history') },
            { value: 'profile', label: t('profile.tab.profile') },
          ]}
        />
      </div>

      {/* ----------------------------- OVERVIEW ----------------------------- */}
      {tab === 'overview' && (
        <div className="space-y-5">
          {/* Core Body & Training KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {/* BMI */}
            <Card className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>BMI</span>
                <Activity className="w-4 h-4 text-[var(--accent)]" />
              </div>
              {summary.bmi.value !== null && summary.bmi.category ? (
                <>
                  <div className="font-num text-2xl font-bold text-[var(--text-primary)]">
                    {localizeDigits(summary.bmi.value.toFixed(1), settings.numeralStyle)}
                  </div>
                  <div className="text-xs font-medium text-[var(--accent)]">
                    {t(`dash.bmiCat.${summary.bmi.category}`)}
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setTab('profile')}
                  className="text-start text-xs text-[var(--accent)] hover:underline cursor-pointer pt-1"
                >
                  {t('analytics.addFieldsPrompt').replace('{fields}', missingText(summary.bmi.missingFields))}
                </button>
              )}
            </Card>

            {/* BMR */}
            <Card className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>BMR</span>
                <Flame className="w-4 h-4 text-amber-500" />
              </div>
              {summary.bmr.value !== null ? (
                <>
                  <div className="font-num text-2xl font-bold text-[var(--text-primary)]">
                    {formatNumber(summary.bmr.value, settings.numeralStyle)}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    kcal/{t('analytics.perDay')}
                    {summary.bmr.isNeutralEstimate ? ` · ${t('analytics.neutralEstimate')}` : ''}
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setTab('profile')}
                  className="text-start text-xs text-[var(--accent)] hover:underline cursor-pointer pt-1"
                >
                  {t('analytics.addFieldsPrompt').replace('{fields}', missingText(summary.bmr.missingFields))}
                </button>
              )}
            </Card>

            {/* TDEE */}
            <Card className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>TDEE</span>
                <TrendingUp className="w-4 h-4 text-emerald-500" />
              </div>
              {summary.tdee.value !== null && summary.tdee.activityLevel ? (
                <>
                  <div className="font-num text-2xl font-bold text-[var(--text-primary)]">
                    {formatNumber(summary.tdee.value, settings.numeralStyle)}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] truncate">
                    kcal/{t('analytics.perDay')} · {t(`analytics.activity.${summary.tdee.activityLevel}`)}
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setTab('profile')}
                  className="text-start text-xs text-[var(--accent)] hover:underline cursor-pointer pt-1"
                >
                  {t('analytics.addFieldsPrompt').replace('{fields}', missingText(summary.tdee.missingFields))}
                </button>
              )}
            </Card>

            {/* Consistency */}
            <Card className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>{t('analytics.consistency')}</span>
                <BarChart3 className="w-4 h-4 text-blue-500" />
              </div>
              <div className="font-num text-2xl font-bold text-[var(--text-primary)]">
                {localizeDigits(`${summary.consistencyRatePct}%`, settings.numeralStyle)}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {t('analytics.streakDays').replace(
                  '{d}',
                  localizeDigits(summary.currentStreakDays, settings.numeralStyle)
                )}{' '}
                ·{' '}
                {t('analytics.volumeShort')}:{' '}
                {formatNumber(
                  convertWeightForDisplay(summary.weeklyVolumeKg, settings.unitSystem),
                  settings.numeralStyle,
                  { maximumFractionDigits: 0 }
                )}{' '}
                {weightUnit}
              </div>
            </Card>
          </div>

          {/* Non-intrusive BMI screening disclaimer */}
          <p className="text-[11px] text-[var(--text-muted)] px-1">{t('dash.bmiDisclaimer')}</p>

          {/* Active Goals Overview */}
          <Card className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--text-primary)] inline-flex items-center gap-2">
                <Target className="w-4 h-4 text-[var(--accent)]" />
                {t('analytics.activeGoals')}
              </h2>
              <Button variant="ghost" size="sm" onClick={() => setTab('goals')}>
                {t('analytics.manageGoals')}
              </Button>
            </div>
            {goalSnapshots.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--bg-surface-muted)] px-4 py-3 text-xs text-[var(--text-muted)]">
                <span>{t('goals.empty')}</span>
                <Button variant="secondary" size="sm" onClick={() => setTab('goals')}>
                  {t('goals.addBtn')}
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {goalSnapshots.slice(0, 6).map((snap) => (
                  <div
                    key={snap.goal.id}
                    className="flex items-center gap-3 rounded-xl bg-[var(--bg-surface-muted)] p-3"
                  >
                    <GoalProgressRing
                      size={48}
                      strokeWidth={5}
                      percent={snap.progressPct}
                      tone={
                        snap.computedStatus === 'completed'
                          ? 'success'
                          : snap.computedStatus === 'overdue'
                            ? 'warning'
                            : 'accent'
                      }
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {snap.goal.label}
                      </div>
                      <div className="font-num text-[11px] text-[var(--text-muted)] mt-0.5">
                        {snap.hasData
                          ? localizeDigits(snap.currentValue, settings.numeralStyle)
                          : '—'}{' '}
                        / {localizeDigits(snap.goal.targetValue, settings.numeralStyle)}{' '}
                        {t(`goals.unit.${snap.goal.unit}`)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Compact Consistency Heatmap */}
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                {t('analytics.heatmapTitle')}
              </h2>
              <span className="text-xs text-[var(--text-muted)] font-num">
                {t('analytics.activeLast30').replace(
                  '{n}',
                  localizeDigits(summary.activeDaysLast30, settings.numeralStyle)
                )}
              </span>
            </div>
            <ConsistencyHeatmap cells={heatmapCells} weeks={heatmapWeeks} />
          </Card>

          {/* Quick Actions */}
          <div className="flex flex-wrap gap-2.5">
            <Button
              variant="primary"
              iconStart={<Dumbbell className="w-4 h-4" />}
              onClick={() => setStrengthModalOpen(true)}
            >
              {t('analytics.logStrengthBtn')}
            </Button>
            <Button variant="secondary" onClick={() => setTab('charts')}>
              {t('analytics.tab.charts')}
            </Button>
            <Button variant="secondary" onClick={() => setTab('profile')}>
              {t('analytics.updateBodyMetrics')}
            </Button>
          </div>
        </div>
      )}

      {/* ------------------------------ CHARTS ------------------------------ */}
      {tab === 'charts' && (
        <div className="space-y-5">
          {/* Shared Time Range Selector */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap gap-1 rounded-xl bg-[var(--bg-surface-muted)] p-1">
              {TIME_RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`yal-focus rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    range === r
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t(`analytics.range.${r}`)}
                </button>
              ))}
            </div>

            <Button
              variant="primary"
              size="sm"
              iconStart={<Plus className="w-4 h-4" />}
              onClick={() => setStrengthModalOpen(true)}
            >
              {t('analytics.logStrengthBtn')}
            </Button>
          </div>

          {/* Weight & BMI Trend */}
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                {t('analytics.weightBmiTitle')}
              </h2>
              <Button variant="ghost" size="sm" onClick={() => setTab('profile')}>
                {t('profile.weightAddTitle')}
              </Button>
            </div>
            <WeightBmiLineChart
              points={weightBmiSeries}
              targetWeightDisplay={targetWeightDisplay}
              emptyText={t('profile.weightEmpty')}
            />
          </Card>

          {/* Strength Progression (1RM & Max Weight) */}
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                {t('analytics.strengthTitle')}
              </h2>
              {loggedExerciseOptions.length > 0 && (
                <select
                  value={activeExerciseId}
                  onChange={(e) => setSelectedExerciseId(e.target.value)}
                  className="yal-focus min-h-[36px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-2.5 text-xs text-[var(--text-primary)] cursor-pointer"
                >
                  {loggedExerciseOptions.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name[settings.language]}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <StrengthProgressionChart
              points={strengthSeries}
              emptyText={t('analytics.strengthEmpty')}
            />
          </Card>

          {/* Weekly Training Volume */}
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                {t('analytics.volumeTitle')}
              </h2>
              <select
                value={volumeMuscleFilter}
                onChange={(e) => setVolumeMuscleFilter(e.target.value as 'all' | MuscleGroup)}
                className="yal-focus min-h-[36px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-2.5 text-xs text-[var(--text-primary)] cursor-pointer"
              >
                <option value="all">{t('analytics.allMuscles')}</option>
                {MUSCLE_GROUPS.map((m) => (
                  <option key={m} value={m}>
                    {t(`muscle.${m}`)}
                  </option>
                ))}
              </select>
            </div>
            <WeeklyVolumeBarChart
              buckets={weeklyVolumeSeries}
              emptyText={t('analytics.volumeEmpty')}
            />
          </Card>

          {/* Consistency Heatmap */}
          <Card className="space-y-3">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {t('analytics.heatmapTitle')}
            </h2>
            <ConsistencyHeatmap cells={heatmapCells} weeks={heatmapWeeks} />
          </Card>

          {/* Recent logged strength sets */}
          {strengthLogs.length > 0 && (
            <Card padding="none" className="overflow-hidden">
              <div className="px-5 py-3.5 text-sm font-semibold text-[var(--text-primary)]">
                {t('analytics.recentStrengthSets')}
              </div>
              {[...strengthLogs].reverse().slice(0, 12).map((log) => {
                const e1rm = estimateOneRepMaxEpley(log.weightKg, log.reps);
                return (
                  <div key={log.id}>
                    <CardDivider />
                    <div className="px-5 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                          {log.exerciseName[settings.language]}
                        </div>
                        <div className="text-xs text-[var(--text-muted)] flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span>{formatCalendarDate(log.dateKey, settings.language, settings.numeralStyle)}</span>
                          <span>·</span>
                          <span>{t(`muscle.${log.muscleGroup}`)}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-end font-num">
                          <div className="text-xs font-semibold text-[var(--text-primary)]">
                            {localizeDigits(`${log.sets}×${log.reps}`, settings.numeralStyle)} @{' '}
                            {localizeDigits(
                              convertWeightForDisplay(log.weightKg, settings.unitSystem),
                              settings.numeralStyle
                            )}{' '}
                            {weightUnit}
                          </div>
                          {e1rm !== null && (
                            <div className="text-[11px] text-[var(--accent)]">
                              {t('analytics.est1rm')}:{' '}
                              {localizeDigits(
                                convertWeightForDisplay(e1rm, settings.unitSystem),
                                settings.numeralStyle
                              )}{' '}
                              {weightUnit}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          aria-label={t('profile.delete')}
                          onClick={() => void handleDeleteStrengthLog(log.id)}
                          className="yal-focus min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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

      {/* ------------------------------ GOALS ------------------------------- */}
      {tab === 'goals' && (
        <GoalManager
          snapshots={goalSnapshots}
          exercises={exercises}
          onSave={async (goal) => {
            await upsertTypedGoal(goal);
            showToast(t('goals.savedToast'), 'success');
          }}
          onDelete={async (id) => {
            await deleteTypedGoal(id);
            showToast(t('goals.deletedToast'), 'info');
          }}
        />
      )}

      {/* ----------------------------- HISTORY ------------------------------ */}
      {tab === 'history' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative sm:col-span-1">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('history.searchPlaceholder')}
                className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] ps-10 pe-3 text-sm text-[var(--text-primary)]"
              />
            </div>

            <select
              value={historyRange}
              onChange={(e) => setHistoryRange(e.target.value as ProgressRange)}
              aria-label={t('analytics.dateRangeFilter')}
              className="yal-focus min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] cursor-pointer"
            >
              {TIME_RANGES.map((r) => (
                <option key={r} value={r}>
                  {t(`analytics.range.${r}`)}
                </option>
              ))}
            </select>

            <select
              value={historyMuscleFilter}
              onChange={(e) => setHistoryMuscleFilter(e.target.value as 'all' | MuscleGroup)}
              aria-label={t('analytics.muscleFilter')}
              className="yal-focus min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] cursor-pointer"
            >
              <option value="all">{t('analytics.allMuscles')}</option>
              {MUSCLE_GROUPS.map((m) => (
                <option key={m} value={m}>
                  {t(`muscle.${m}`)}
                </option>
              ))}
            </select>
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
                const title = resolveHistoryTitle(item);
                const stats = computeSessionSummaryStats(item, strengthLogs, fastestRecords);

                return (
                  <div key={item.id}>
                    {idx > 0 && <CardDivider />}
                    <button
                      type="button"
                      onClick={() => setSelectedHistoryItem(item)}
                      className="yal-focus w-full px-5 py-3.5 flex items-center justify-between gap-4 text-start hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                            {title}
                          </span>
                          {stats.hasPr && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-500">
                              <Award className="w-3 h-3" />
                              PR
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--text-muted)] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>{t(`history.kind.${item.kind}`)}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {formatCalendarDate(item.endedAt, settings.language, settings.numeralStyle)}
                          </span>
                          {stats.totalSets > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-num">
                                {localizeDigits(stats.totalSets, settings.numeralStyle)}{' '}
                                {t('analytics.setsUnit')}
                              </span>
                            </>
                          )}
                          {stats.totalVolumeKg > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-num">
                                {formatNumber(
                                  convertWeightForDisplay(stats.totalVolumeKg, settings.unitSystem),
                                  settings.numeralStyle,
                                  { maximumFractionDigits: 0 }
                                )}{' '}
                                {weightUnit}
                              </span>
                            </>
                          )}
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

      {/* ----------------------------- PROFILE ------------------------------ */}
      {tab === 'profile' && (
        <BodyProfilePanel
          profile={profile}
          weights={weights}
          onSaveProfile={async (next) => {
            await saveUserProfile(next);
          }}
          onUpsertWeight={async (entry) => {
            await upsertWeightEntry(entry);
          }}
          onDeleteWeight={async (id) => {
            await deleteWeightEntry(id);
          }}
        />
      )}

      {/* Log Strength Set Modal */}
      <Modal
        open={strengthModalOpen}
        onClose={() => setStrengthModalOpen(false)}
        title={t('analytics.logStrengthTitle')}
        maxWidthClass="sm:max-w-md"
      >
        <form onSubmit={(e) => void handleSaveStrengthLog(e)} className="space-y-4">
          <label className="block space-y-1 text-xs text-[var(--text-secondary)]">
            <span>{t('goals.exerciseLabel')}</span>
            <select
              value={logExId}
              onChange={(e) => setLogExId(e.target.value)}
              required
              className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)] cursor-pointer"
            >
              {exercises.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name[settings.language]}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1 text-xs text-[var(--text-secondary)]">
            <span>{t('profile.weightDate')}</span>
            <input
              type="date"
              value={logDate}
              onChange={(e) => setLogDate(e.target.value)}
              required
              className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
            />
          </label>

          <div className="grid grid-cols-3 gap-3">
            <label className="space-y-1 text-xs text-[var(--text-secondary)]">
              <span>{t('analytics.setsUnit')}</span>
              <input
                type="number"
                min={1}
                max={50}
                required
                value={logSets}
                onChange={(e) => setLogSets(e.target.value)}
                className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
              />
            </label>
            <label className="space-y-1 text-xs text-[var(--text-secondary)]">
              <span>{t('challenges.repsUnit')}</span>
              <input
                type="number"
                min={1}
                max={200}
                required
                value={logReps}
                onChange={(e) => setLogReps(e.target.value)}
                className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
              />
            </label>
            <label className="space-y-1 text-xs text-[var(--text-secondary)]">
              <span>{weightUnit}</span>
              <input
                type="number"
                step="0.5"
                min={0.5}
                required
                value={logWeight}
                onChange={(e) => setLogWeight(e.target.value)}
                className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm font-num text-[var(--text-primary)]"
              />
            </label>
          </div>

          {preview1Rm !== null && (
            <div className="rounded-xl bg-[var(--bg-surface-muted)] px-3.5 py-2 text-xs text-[var(--text-secondary)]">
              {t('analytics.est1rm')} (Epley):{' '}
              <strong className="font-num text-[var(--accent)]">
                {localizeDigits(preview1Rm.toFixed(1), settings.numeralStyle)} {weightUnit}
              </strong>
            </div>
          )}

          <label className="block space-y-1 text-xs text-[var(--text-secondary)]">
            <span>{t('profile.weightNote')}</span>
            <input
              type="text"
              value={logNote}
              onChange={(e) => setLogNote(e.target.value)}
              className="yal-focus w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)]"
            />
          </label>

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" onClick={() => setStrengthModalOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" variant="primary">
              {t('common.save')}
            </Button>
          </div>
        </form>
      </Modal>

      <HistoryDetailModal
        item={selectedHistoryItem}
        onClose={() => setSelectedHistoryItem(null)}
      />
    </div>
  );
}
