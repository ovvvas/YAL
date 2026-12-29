import type { ChallengeId, ChallengeLogEntry } from '../challenges/types';
import type { LanguageCode, NumeralStyle } from '../../core/types';
import { localizeDigits } from '../../core/utils/format';
import type { WorkoutLogEntry } from '../wods/types';
import type {
  BmiCategory,
  ChallengeRecordStats,
  ProgressDataPoint,
  ProgressRange,
  TimerLogEntry,
  UnifiedHistoryItem,
  UserProfile,
  WeeklyDayBucket,
  WeeklyDurationStats,
} from './types';

export const ALL_CHALLENGE_IDS: readonly ChallengeId[] = [
  'deck-of-pain',
  'juarez-valley',
  'ladder',
  'mike-tyson',
  'greasing-groove',
  'wave-after-wave',
  'five-hundred',
  'persian-push-up',
  'haft-khan',
];

export function toLocalDateKey(input: Date | string): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return '1970-01-01';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y || 1970, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

/**
 * Deterministic daily challenge rotation keyed to the user's local calendar date.
 */
export function getDailyChallengeId(date: Date = new Date()): ChallengeId {
  const key = toLocalDateKey(date);
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return ALL_CHALLENGE_IDS[hash % ALL_CHALLENGE_IDS.length];
}

/**
 * Formats dates as Jalali (Solar Hijri) when lang === 'fa', Gregorian when lang === 'en'.
 */
export function formatCalendarDate(
  input: Date | string,
  lang: LanguageCode,
  style: NumeralStyle,
  options: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' }
): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return '';
  try {
    const locale = lang === 'fa' ? 'fa-IR-u-ca-persian' : 'en-US';
    const raw = new Intl.DateTimeFormat(locale, options).format(date);
    return localizeDigits(raw, style);
  } catch {
    return localizeDigits(toLocalDateKey(date), style);
  }
}

export function formatWeekdayShort(
  date: Date,
  lang: LanguageCode
): string {
  try {
    const locale = lang === 'fa' ? 'fa-IR-u-ca-persian' : 'en-US';
    return new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date);
  } catch {
    return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][date.getDay()] ?? '';
  }
}

export function unifyHistoryLogs(
  workoutLogs: readonly WorkoutLogEntry[],
  challengeLogs: readonly ChallengeLogEntry[],
  timerLogs: readonly TimerLogEntry[]
): UnifiedHistoryItem[] {
  const unified: UnifiedHistoryItem[] = [];

  for (const w of workoutLogs) {
    unified.push({
      id: `wod-${w.id}`,
      kind: w.source === 'quick-generator' ? 'quick' : 'wod',
      dateKey: toLocalDateKey(w.endedAt),
      startedAt: w.startedAt,
      endedAt: w.endedAt,
      titleBilingual: w.wodTitle,
      totalElapsedMs: Math.max(0, w.totalElapsedMs),
      totalReps: 0,
      completedUnits: w.roundsCompleted,
      totalUnits: w.roundsCompleted,
      timerSplits: w.splits,
      rawWorkout: w,
    });
  }

  for (const c of challengeLogs) {
    unified.push({
      id: `ch-${c.id}`,
      kind: 'challenge',
      dateKey: toLocalDateKey(c.endedAt),
      startedAt: c.startedAt,
      endedAt: c.endedAt,
      challengeId: c.challengeId,
      totalElapsedMs: Math.max(0, c.totalElapsedMs),
      totalReps: Math.max(0, c.totalReps),
      completedUnits: c.completedUnits,
      totalUnits: c.totalUnits,
      challengeSplits: c.splits,
      rawChallenge: c,
    });
  }

  for (const t of timerLogs) {
    unified.push({
      id: `tm-${t.id}`,
      kind: 'timer',
      dateKey: toLocalDateKey(t.endedAt),
      startedAt: t.startedAt,
      endedAt: t.endedAt,
      timerMode: t.mode,
      totalElapsedMs: Math.max(0, t.totalElapsedMs),
      totalReps: 0,
      completedUnits: t.roundsCompleted,
      totalUnits: t.roundsCompleted,
      timerSplits: t.splits,
      rawTimer: t,
    });
  }

  return unified.sort((a, b) => b.endedAt.localeCompare(a.endedAt));
}

/**
 * Start of week: Saturday (6) for Persian calendar, Monday (1) for English/ISO.
 */
export function getWeekStart(date: Date, lang: LanguageCode): Date {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
  const day = result.getDay(); // 0=Sun..6=Sat
  const offset = lang === 'fa' ? (day + 1) % 7 : (day + 6) % 7;
  result.setDate(result.getDate() - offset);
  return result;
}

export function buildWeeklyCalendar(
  items: readonly UnifiedHistoryItem[],
  lang: LanguageCode,
  today: Date = new Date()
): WeeklyDayBucket[] {
  const weekStart = getWeekStart(today, lang);
  const todayKey = toLocalDateKey(today);
  const byDay = new Map<string, UnifiedHistoryItem[]>();

  for (const item of items) {
    const existing = byDay.get(item.dateKey);
    if (existing) existing.push(item);
    else byDay.set(item.dateKey, [item]);
  }

  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(weekStart);
    date.setDate(weekStart.getDate() + i);
    const dateKey = toLocalDateKey(date);
    const dayItems = byDay.get(dateKey) ?? [];
    return {
      dateKey,
      date,
      isToday: dateKey === todayKey,
      items: dayItems,
      totalDurationMs: dayItems.reduce((sum, x) => sum + x.totalElapsedMs, 0),
    };
  });
}

export function computeWeeklyDurationStats(
  items: readonly UnifiedHistoryItem[],
  profile: Pick<UserProfile, 'weeklyGoalMode' | 'weeklyGoalMinutes' | 'weeklyGoalDays'>,
  lang: LanguageCode,
  today: Date = new Date()
): WeeklyDurationStats {
  const currentStart = getWeekStart(today, lang);
  const currentEnd = new Date(currentStart);
  currentEnd.setDate(currentStart.getDate() + 7);

  const prevStart = new Date(currentStart);
  prevStart.setDate(currentStart.getDate() - 7);

  let currentWeekMs = 0;
  let previousWeekMs = 0;
  const activeDaysSet = new Set<string>();

  for (const item of items) {
    const d = parseLocalDateKey(item.dateKey);
    if (d >= currentStart && d < currentEnd) {
      currentWeekMs += item.totalElapsedMs;
      activeDaysSet.add(item.dateKey);
    } else if (d >= prevStart && d < currentStart) {
      previousWeekMs += item.totalElapsedMs;
    }
  }

  const deltaMs = currentWeekMs - previousWeekMs;
  const deltaPct = previousWeekMs > 0 ? Math.round((deltaMs / previousWeekMs) * 100) : null;
  const currentWeekDays = activeDaysSet.size;
  const goalPct =
    profile.weeklyGoalMode === 'days'
      ? Math.min(100, Math.round((currentWeekDays / Math.max(1, profile.weeklyGoalDays)) * 100))
      : Math.min(
          100,
          Math.round((currentWeekMs / 60000 / Math.max(1, profile.weeklyGoalMinutes)) * 100)
        );

  return {
    currentWeekMs,
    previousWeekMs,
    deltaMs,
    deltaPct,
    currentWeekDays,
    goalPct,
  };
}

export function buildProgressSeries(
  items: readonly UnifiedHistoryItem[],
  range: ProgressRange,
  lang: LanguageCode,
  style: NumeralStyle,
  today: Date = new Date()
): ProgressDataPoint[] {
  const endDay = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59, 999);

  if (range === '7d') {
    const buckets: ProgressDataPoint[] = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i, 0, 0, 0, 0);
      const next = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
      const key = toLocalDateKey(d);
      const matched = items.filter((item) => item.dateKey === key);
      buckets.push({
        key,
        label: formatWeekdayShort(d, lang),
        startDate: d,
        endDate: next,
        durationMin: Math.round(matched.reduce((s, x) => s + x.totalElapsedMs, 0) / 60000),
        count: matched.length,
        volumeReps: matched.reduce((s, x) => s + x.totalReps, 0),
      });
    }
    return buckets;
  }

  if (range === '30d') {
    // 6 buckets of 5 days each
    const buckets: ProgressDataPoint[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const start = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() - (i * 5 + 4),
        0,
        0,
        0,
        0
      );
      const end = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() - i * 5,
        23,
        59,
        59,
        999
      );
      const matched = items.filter((item) => {
        const d = parseLocalDateKey(item.dateKey);
        return d >= start && d <= end;
      });
      buckets.push({
        key: `${toLocalDateKey(start)}-${toLocalDateKey(end)}`,
        label: formatCalendarDate(end, lang, style, { month: 'short', day: 'numeric' }),
        startDate: start,
        endDate: end,
        durationMin: Math.round(matched.reduce((s, x) => s + x.totalElapsedMs, 0) / 60000),
        count: matched.length,
        volumeReps: matched.reduce((s, x) => s + x.totalReps, 0),
      });
    }
    return buckets;
  }

  if (range === '90d') {
    // 6 buckets of 15 days each
    const buckets: ProgressDataPoint[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const start = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() - (i * 15 + 14),
        0,
        0,
        0,
        0
      );
      const end = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() - i * 15,
        23,
        59,
        59,
        999
      );
      const matched = items.filter((item) => {
        const d = parseLocalDateKey(item.dateKey);
        return d >= start && d <= end;
      });
      buckets.push({
        key: `${toLocalDateKey(start)}-${toLocalDateKey(end)}`,
        label: formatCalendarDate(end, lang, style, { month: 'short', day: 'numeric' }),
        startDate: start,
        endDate: end,
        durationMin: Math.round(matched.reduce((s, x) => s + x.totalElapsedMs, 0) / 60000),
        count: matched.length,
        volumeReps: matched.reduce((s, x) => s + x.totalReps, 0),
      });
    }
    return buckets;
  }

  // All-time grouped by YYYY-MM
  const byMonth = new Map<string, UnifiedHistoryItem[]>();
  for (const item of items) {
    const monthKey = item.dateKey.slice(0, 7);
    const arr = byMonth.get(monthKey);
    if (arr) arr.push(item);
    else byMonth.set(monthKey, [item]);
  }
  const sortedMonths = [...byMonth.keys()].sort();
  if (sortedMonths.length === 0) {
    return [
      {
        key: toLocalDateKey(today).slice(0, 7),
        label: formatCalendarDate(endDay, lang, style, { month: 'short' }),
        startDate: endDay,
        endDate: endDay,
        durationMin: 0,
        count: 0,
        volumeReps: 0,
      },
    ];
  }
  return sortedMonths.map((mk) => {
    const [y, m] = mk.split('-').map(Number);
    const start = new Date(y, (m || 1) - 1, 1, 0, 0, 0, 0);
    const end = new Date(y, m || 1, 0, 23, 59, 59, 999);
    const matched = byMonth.get(mk) ?? [];
    return {
      key: mk,
      label: formatCalendarDate(start, lang, style, { month: 'short', year: '2-digit' }),
      startDate: start,
      endDate: end,
      durationMin: Math.round(matched.reduce((s, x) => s + x.totalElapsedMs, 0) / 60000),
      count: matched.length,
      volumeReps: matched.reduce((s, x) => s + x.totalReps, 0),
    };
  });
}

export function computeChallengeStats(
  challengeLogs: readonly ChallengeLogEntry[]
): ChallengeRecordStats {
  const countsById: Partial<Record<ChallengeId, number>> = {};
  let fastestDeckOfPainMs: number | null = null;
  let fastestFiveHundredMs: number | null = null;
  let fastestPersianPushUpMs: number | null = null;
  let bestDopDate = '';
  let bestFhDate = '';
  let bestPpDate = '';

  for (const log of challengeLogs) {
    countsById[log.challengeId] = (countsById[log.challengeId] ?? 0) + 1;
    const isFullCompletion =
      log.totalUnits > 0 && log.completedUnits >= log.totalUnits && log.totalElapsedMs > 0;
    if (!isFullCompletion) continue;

    if (
      log.challengeId === 'deck-of-pain' &&
      (fastestDeckOfPainMs === null || log.totalElapsedMs < fastestDeckOfPainMs)
    ) {
      fastestDeckOfPainMs = log.totalElapsedMs;
      bestDopDate = log.endedAt;
    }
    if (
      log.challengeId === 'five-hundred' &&
      (fastestFiveHundredMs === null || log.totalElapsedMs < fastestFiveHundredMs)
    ) {
      fastestFiveHundredMs = log.totalElapsedMs;
      bestFhDate = log.endedAt;
    }
    if (
      log.challengeId === 'persian-push-up' &&
      (fastestPersianPushUpMs === null || log.totalElapsedMs < fastestPersianPushUpMs)
    ) {
      fastestPersianPushUpMs = log.totalElapsedMs;
      bestPpDate = log.endedAt;
    }
  }

  const recentPrs: ChallengeRecordStats['recentPrs'] = [];
  if (fastestDeckOfPainMs !== null) {
    recentPrs.push({
      challengeId: 'deck-of-pain',
      label: 'fastest',
      valueMs: fastestDeckOfPainMs,
      endedAt: bestDopDate,
    });
  }
  if (fastestFiveHundredMs !== null) {
    recentPrs.push({
      challengeId: 'five-hundred',
      label: 'fastest',
      valueMs: fastestFiveHundredMs,
      endedAt: bestFhDate,
    });
  }
  if (fastestPersianPushUpMs !== null) {
    recentPrs.push({
      challengeId: 'persian-push-up',
      label: 'fastest',
      valueMs: fastestPersianPushUpMs,
      endedAt: bestPpDate,
    });
  }
  recentPrs.sort((a, b) => b.endedAt.localeCompare(a.endedAt));

  return {
    totalCompleted: challengeLogs.length,
    countsById,
    fastestDeckOfPainMs,
    fastestFiveHundredMs,
    fastestPersianPushUpMs,
    recentPrs,
  };
}

export function computeBmi(weightKg: number | null, heightCm: number | null): number | null {
  if (!weightKg || !heightCm || weightKg <= 0 || heightCm <= 0) return null;
  const meters = heightCm / 100;
  return Math.round((weightKg / (meters * meters)) * 10) / 10;
}

export function getBmiCategory(bmi: number): BmiCategory {
  if (bmi < 18.5) return 'underweight';
  if (bmi < 25) return 'normal';
  if (bmi < 30) return 'overweight';
  return 'obese';
}

export function kgToLb(kg: number): number {
  return Math.round(kg * 2.20462 * 10) / 10;
}

export function lbToKg(lb: number): number {
  return Math.round((lb / 2.20462) * 10) / 10;
}

export function cmToInches(cm: number): number {
  return Math.round((cm / 2.54) * 10) / 10;
}

export function inchesToCm(inches: number): number {
  return Math.round(inches * 2.54 * 10) / 10;
}
