import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Dumbbell,
  Flame,
  Play,
  Scale,
  Timer,
  Trophy,
  User,
} from 'lucide-react';
import { useAppSettings } from '../../core/context/AppSettingsContext';
import { eventBus } from '../../core/events/eventBus';
import type { NavRoute } from '../../core/types';
import { formatWeight, localizeDigits } from '../../core/utils/format';
import { PageHeader } from '../../shared/layout/PageHeader';
import { Button, Card, CardDivider, SegmentedControl } from '../../shared/ui';
import { loadChallengeLogs } from '../challenges/storage/challengeRepository';
import type { ChallengeId, ChallengeLogEntry } from '../challenges/types';
import {
  buildProgressSeries,
  buildWeeklyCalendar,
  computeBmi,
  computeChallengeStats,
  computeWeeklyDurationStats,
  formatCalendarDate,
  formatWeekdayShort,
  getBmiCategory,
  getDailyChallengeId,
  toLocalDateKey,
  unifyHistoryLogs,
} from '../profile/analytics';
import {
  createDefaultProfile,
  loadTimerLogs,
  loadUserProfile,
  loadWeightEntries,
} from '../profile/profileRepository';
import type {
  ProgressMetric,
  ProgressRange,
  UnifiedHistoryItem,
  UserProfile,
  WeightEntry,
} from '../profile/types';
import { formatClockMs } from '../timer/engine/formatClock';
import { loadWorkoutLogs } from '../wods/wodRepository';
import { TodaysPlanCard } from '../routines';
import { BmiTrendChart } from './components/BmiTrendChart';
import { ProgressTrendChart } from './components/ProgressTrendChart';

export interface DashboardViewProps {
  onNavigate: (route: NavRoute) => void;
  onStartChallenge?: (challengeId: ChallengeId) => void;
  onStartRoutine?: (routineId: string) => void;
  onOpenSchedule?: () => void;
}

export function DashboardView({
  onNavigate,
  onStartChallenge,
  onStartRoutine,
  onOpenSchedule,
}: DashboardViewProps) {
  const { settings, t } = useAppSettings();

  const [profile, setProfile] = useState<UserProfile>(() => createDefaultProfile());
  const [weights, setWeights] = useState<WeightEntry[]>([]);
  const [challengeLogs, setChallengeLogs] = useState<ChallengeLogEntry[]>([]);
  const [history, setHistory] = useState<UnifiedHistoryItem[]>([]);
  const [selectedDateKey, setSelectedDateKey] = useState(() => toLocalDateKey(new Date()));
  const [progressRange, setProgressRange] = useState<ProgressRange>('7d');
  const [progressMetric, setProgressMetric] = useState<ProgressMetric>('duration');

  const refreshAll = useCallback(async () => {
    const [p, w, wods, challenges, timers] = await Promise.all([
      loadUserProfile(),
      loadWeightEntries(),
      loadWorkoutLogs(),
      loadChallengeLogs(),
      loadTimerLogs(),
    ]);
    setProfile(p);
    setWeights(w);
    setChallengeLogs(challenges);
    setHistory(unifyHistoryLogs(wods, challenges, timers));
  }, []);

  useEffect(() => {
    void refreshAll();
    const unsubs = [
      eventBus.on('workout:logged', () => void refreshAll()),
      eventBus.on('challenge:completed', () => void refreshAll()),
      eventBus.on('timer:logged', () => void refreshAll()),
      eventBus.on('profile:updated', () => void refreshAll()),
      eventBus.on('storage:imported', () => void refreshAll()),
    ];
    return () => unsubs.forEach((u) => u());
  }, [refreshAll]);

  const dailyChallengeId = useMemo(() => getDailyChallengeId(new Date()), []);
  const weekDays = useMemo(
    () => buildWeeklyCalendar(history, settings.language, new Date()),
    [history, settings.language]
  );
  const selectedDay = weekDays.find((d) => d.dateKey === selectedDateKey) ?? weekDays.find((d) => d.isToday) ?? weekDays[0];

  const weeklyStats = useMemo(
    () => computeWeeklyDurationStats(history, profile, settings.language, new Date()),
    [history, profile, settings.language]
  );
  const progressPoints = useMemo(
    () =>
      buildProgressSeries(history, progressRange, settings.language, settings.numeralStyle, new Date()),
    [history, progressRange, settings.language, settings.numeralStyle]
  );
  const challengeStats = useMemo(() => computeChallengeStats(challengeLogs), [challengeLogs]);

  const latestWeightKg =
    weights.length > 0 ? weights[weights.length - 1].weightKg : profile.currentWeightKg;
  const latestBmi = computeBmi(latestWeightKg, profile.heightCm);

  const bmiChartEntries = useMemo<WeightEntry[]>(() => {
    if (weights.length > 0) return weights;
    if (profile.currentWeightKg && profile.heightCm) {
      return [
        {
          id: 'profile-seed',
          dateKey: toLocalDateKey(new Date()),
          weightKg: profile.currentWeightKg,
          createdAt: profile.updatedAt,
        },
      ];
    }
    return [];
  }, [weights, profile.currentWeightKg, profile.heightCm, profile.updatedAt]);

  const currentWeekMin = Math.round(weeklyStats.currentWeekMs / 60000);
  const prevWeekMin = Math.round(weeklyStats.previousWeekMs / 60000);
  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - weeklyStats.goalPct / 100);

  const greeting = profile.displayName.trim()
    ? t('dash.welcomeNamed', { name: profile.displayName.trim() })
    : t('dash.welcomeAnon');

  return (
    <div className="space-y-6">
      <PageHeader
        title={greeting}
        subtitle={t('dash.subtitle')}
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onNavigate('profile')}
            iconStart={<User className="w-4 h-4" />}
          >
            {t('dash.openProfile')}
          </Button>
        }
      />

      <TodaysPlanCard
        onStartRoutine={(routineId) => {
          if (onStartRoutine) onStartRoutine(routineId);
          else onNavigate('workouts');
        }}
        onOpenSchedule={() => {
          if (onOpenSchedule) onOpenSchedule();
          else onNavigate('workouts');
        }}
      />

      {/* Row 1: Daily Challenge + Weekly Workout Duration */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <Card className="lg:col-span-7 flex flex-col justify-between gap-5">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
              <Flame className="w-4 h-4 text-[var(--accent)]" />
              <span>{t('dash.dailyTitle')}</span>
              <span aria-hidden="true">·</span>
              <span>{t('dash.dailyRotated')}</span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              {t(`challenge.${dailyChallengeId}.title`)}
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              {t(`challenge.${dailyChallengeId}.desc`)}
            </p>
            <div className="text-xs text-[var(--text-muted)]">
              {t(`challenge.${dailyChallengeId}.meta`)}
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Button
              variant="primary"
              iconStart={<Play className="w-4 h-4" />}
              onClick={() => {
                if (onStartChallenge) {
                  onStartChallenge(dailyChallengeId);
                } else {
                  onNavigate('challenges');
                }
              }}
            >
              {t('dash.dailyStart')}
            </Button>
            <Button
              variant="secondary"
              iconStart={<Dumbbell className="w-4 h-4" />}
              onClick={() => onNavigate('workouts')}
            >
              {t('dash.startFirstWorkout')}
            </Button>
          </div>
        </Card>

        {/* Weekly Workout Duration Ring */}
        <Card className="lg:col-span-5 flex flex-col justify-between gap-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <Timer className="w-4 h-4 text-[var(--accent)]" />
            <span>{t('dash.durationTitle')}</span>
          </div>

          <div className="flex items-center gap-5">
            <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 96 96" className="w-24 h-24 -rotate-90" aria-hidden="true">
                <circle
                  cx="48"
                  cy="48"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--bg-surface-muted)"
                  strokeWidth="8"
                />
                <circle
                  cx="48"
                  cy="48"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-300"
                />
              </svg>
              <span className="font-num text-lg font-bold text-[var(--text-primary)] absolute">
                {localizeDigits(weeklyStats.goalPct, settings.numeralStyle)}%
              </span>
            </div>

            <div className="space-y-1.5 min-w-0">
              <div className="font-num text-2xl font-bold text-[var(--text-primary)]">
                {t('dash.durationMinutes', {
                  min: localizeDigits(currentWeekMin, settings.numeralStyle),
                })}
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                {profile.weeklyGoalMode === 'days'
                  ? t('dash.durationGoalDays', {
                      days: localizeDigits(profile.weeklyGoalDays, settings.numeralStyle),
                    })
                  : t('dash.durationGoalMin', {
                      min: localizeDigits(profile.weeklyGoalMinutes, settings.numeralStyle),
                    })}{' '}
                ·{' '}
                {t('dash.durationDaysActive', {
                  days: localizeDigits(weeklyStats.currentWeekDays, settings.numeralStyle),
                })}
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                {weeklyStats.deltaPct !== null
                  ? weeklyStats.deltaPct >= 0
                    ? t('dash.durationMore', {
                        pct: localizeDigits(weeklyStats.deltaPct, settings.numeralStyle),
                      })
                    : t('dash.durationLess', {
                        pct: localizeDigits(weeklyStats.deltaPct, settings.numeralStyle),
                      })
                  : `${t('dash.durationLastWeek')}: ${t('dash.durationMinutes', {
                      min: localizeDigits(prevWeekMin, settings.numeralStyle),
                    })}`}
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Row 2: Weekly Calendar */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <Calendar className="w-4 h-4 text-[var(--accent)]" />
            <span>{t('dash.weekTitle')}</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="yal-focus text-xs font-medium text-[var(--accent)] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <span>{t('dash.quickHistory')}</span>
            <ArrowRight className="w-3.5 h-3.5 rtl-flip" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-2">
          {weekDays.map((day) => {
            const isSelected = selectedDay?.dateKey === day.dateKey;
            const hasActivity = day.items.length > 0;
            return (
              <button
                key={day.dateKey}
                type="button"
                onClick={() => setSelectedDateKey(day.dateKey)}
                className={`yal-focus min-h-[68px] rounded-xl border p-2 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : day.isToday
                      ? 'border-[var(--text-muted)] bg-[var(--bg-surface-muted)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-muted)]'
                }`}
              >
                <span className="text-[11px] text-[var(--text-muted)] truncate max-w-full">
                  {formatWeekdayShort(day.date, settings.language)}
                </span>
                <span className="font-num text-sm font-bold text-[var(--text-primary)]">
                  {formatCalendarDate(day.date, settings.language, settings.numeralStyle, {
                    day: 'numeric',
                  })}
                </span>
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full ${
                    hasActivity ? 'bg-[var(--accent)]' : 'bg-transparent'
                  }`}
                />
              </button>
            );
          })}
        </div>

        {selectedDay && (
          <div className="pt-2 border-t border-[var(--border-subtle)]">
            {selectedDay.items.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-1">{t('dash.weekEmptyDay')}</p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {selectedDay.items.map((item) => {
                  const title = item.challengeId
                    ? t(`challenge.${item.challengeId}.title`)
                    : item.titleBilingual
                      ? item.titleBilingual[settings.language]
                      : item.timerMode
                        ? t(`timer.mode.${item.timerMode}`)
                        : t(`history.kind.${item.kind}`);
                  return (
                    <div
                      key={item.id}
                      className="py-2 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-[var(--text-primary)] truncate block">
                          {title}
                        </span>
                        <span className="text-xs text-[var(--text-muted)]">
                          {t(`history.kind.${item.kind}`)}
                        </span>
                      </div>
                      {item.totalElapsedMs > 0 && (
                        <span dir="ltr" className="font-num text-xs font-semibold text-[var(--text-secondary)]">
                          {formatClockMs(item.totalElapsedMs, settings.numeralStyle, {
                            showTenths: true,
                          })}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Row 3: Progress Chart */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {t('dash.progressTitle')}
          </h2>
          <div className="flex flex-wrap gap-2">
            <SegmentedControl<ProgressRange>
              ariaLabel={t('dash.progressTitle')}
              value={progressRange}
              onChange={setProgressRange}
              options={[
                { value: '7d', label: t('dash.range.7d') },
                { value: '30d', label: t('dash.range.30d') },
                { value: '90d', label: t('dash.range.90d') },
                { value: 'all', label: t('dash.range.all') },
              ]}
            />
            <SegmentedControl<ProgressMetric>
              ariaLabel={t('dash.progressTitle')}
              value={progressMetric}
              onChange={setProgressMetric}
              options={[
                { value: 'duration', label: t('dash.metric.duration') },
                { value: 'count', label: t('dash.metric.count') },
                { value: 'volume', label: t('dash.metric.volume') },
              ]}
            />
          </div>
        </div>

        {history.length === 0 ? (
          <div className="py-10 text-center space-y-3">
            <p className="text-sm text-[var(--text-muted)]">{t('dash.progressEmpty')}</p>
            <Button variant="secondary" size="sm" onClick={() => onNavigate('workouts')}>
              {t('dash.startFirstWorkout')}
            </Button>
          </div>
        ) : (
          <ProgressTrendChart points={progressPoints} metric={progressMetric} />
        )}
      </Card>

      {/* Row 4: Completed Challenges + BMI / Body Composition */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <Card className="lg:col-span-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
              <Trophy className="w-4 h-4 text-[var(--accent)]" />
              <span>{t('dash.challengesTitle')}</span>
            </div>
            <span className="font-num text-sm font-bold text-[var(--accent)]">
              {localizeDigits(challengeStats.totalCompleted, settings.numeralStyle)}
            </span>
          </div>

          {challengeStats.totalCompleted === 0 ? (
            <p className="text-sm text-[var(--text-muted)] leading-relaxed py-4">
              {t('dash.challengesEmpty')}
            </p>
          ) : (
            <>
              <div className="divide-y divide-[var(--border-subtle)] text-sm">
                {Object.entries(challengeStats.countsById).map(([cid, count]) => (
                  <div key={cid} className="py-2 flex items-center justify-between gap-3">
                    <span className="text-[var(--text-secondary)]">
                      {t(`challenge.${cid as ChallengeId}.title`)}
                    </span>
                    <span className="font-num font-semibold text-[var(--text-primary)]">
                      {localizeDigits(count ?? 0, settings.numeralStyle)}
                    </span>
                  </div>
                ))}
              </div>

              {(challengeStats.fastestDeckOfPainMs !== null ||
                challengeStats.fastestFiveHundredMs !== null ||
                challengeStats.fastestPersianPushUpMs !== null) && (
                <>
                  <CardDivider />
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-[var(--text-muted)]">
                      {t('dash.prFastest')}
                    </h3>
                    {challengeStats.fastestDeckOfPainMs !== null && (
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-[var(--text-secondary)]">{t('dash.prDeck')}</span>
                        <span dir="ltr" className="font-num font-bold text-[var(--text-primary)]">
                          {formatClockMs(challengeStats.fastestDeckOfPainMs, settings.numeralStyle, {
                            showTenths: true,
                          })}
                        </span>
                      </div>
                    )}
                    {challengeStats.fastestFiveHundredMs !== null && (
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-[var(--text-secondary)]">
                          {t('dash.prFiveHundred')}
                        </span>
                        <span dir="ltr" className="font-num font-bold text-[var(--text-primary)]">
                          {formatClockMs(challengeStats.fastestFiveHundredMs, settings.numeralStyle, {
                            showTenths: true,
                          })}
                        </span>
                      </div>
                    )}
                    {challengeStats.fastestPersianPushUpMs !== null && (
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-[var(--text-secondary)]">{t('dash.prPersian')}</span>
                        <span dir="ltr" className="font-num font-bold text-[var(--text-primary)]">
                          {formatClockMs(
                            challengeStats.fastestPersianPushUpMs,
                            settings.numeralStyle,
                            { showTenths: true }
                          )}
                        </span>
                      </div>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </Card>

        <Card className="lg:col-span-7 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
                <Scale className="w-4 h-4 text-[var(--accent)]" />
                <span>{t('dash.bmiTitle')}</span>
              </div>
              {latestBmi !== null && (
                <div className="text-sm font-num">
                  <span className="font-bold text-[var(--text-primary)]">
                    {localizeDigits(latestBmi.toFixed(1), settings.numeralStyle)}
                  </span>
                  <span className="text-[var(--text-muted)]">
                    {' '}
                    · {t(`dash.bmiCat.${getBmiCategory(latestBmi)}`)}
                  </span>
                  {latestWeightKg !== null && (
                    <span className="text-[var(--text-muted)]">
                      {' '}
                      ·{' '}
                      {formatWeight(
                        latestWeightKg,
                        settings.unitSystem,
                        settings.numeralStyle,
                        settings.language
                      )}
                    </span>
                  )}
                </div>
              )}
            </div>

            {latestBmi === null || !profile.heightCm ? (
              <div className="py-8 text-center space-y-3">
                <p className="text-sm text-[var(--text-muted)]">{t('dash.bmiMissing')}</p>
                <Button variant="secondary" size="sm" onClick={() => onNavigate('profile')}>
                  {t('dash.bmiLogNow')}
                </Button>
              </div>
            ) : (
              <BmiTrendChart entries={bmiChartEntries} heightCm={profile.heightCm} />
            )}
          </div>

          <p className="text-[11px] text-[var(--text-muted)] leading-relaxed pt-2 border-t border-[var(--border-subtle)]">
            {t('dash.bmiDisclaimer')}
          </p>
        </Card>
      </div>
    </div>
  );
}
