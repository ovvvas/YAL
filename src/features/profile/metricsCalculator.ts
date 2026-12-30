import type { LanguageCode, NumeralStyle, UnitSystem } from '../../core/types';
import type { MuscleGroup } from '../exercises/types';
import {
  formatCalendarDate,
  getWeekStart,
  parseLocalDateKey,
  toLocalDateKey,
} from './analytics';
import {
  GoalType,
  type ActivityLevel,
  type BmiCategory,
  type BmiResult,
  type BmrResult,
  type BodyMetricsSummary,
  type ConsistencyStats,
  type GenderOption,
  type GoalDirection,
  type GoalProgressSnapshot,
  type GoalStatus,
  type HeatmapDayCell,
  type HistoryItemKind,
  type MissingMetricField,
  type ProgressRange,
  type SessionSummaryStats,
  type StrengthChartPoint,
  type StrengthLogEntry,
  type TdeeResult,
  type TypedGoal,
  type UnifiedHistoryItem,
  type UserProfile,
  type VolumeBarPoint,
  type WeightBmiChartPoint,
  type WeightEntry,
} from './types';

/* -------------------------------------------------------------------------- */
/*                               Unit Conversion                              */
/* -------------------------------------------------------------------------- */

const KG_TO_LB_FACTOR = 2.2046226218;
const INCH_TO_CM_FACTOR = 2.54;

export function roundTo(value: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function kgToLbExact(kg: number): number {
  return roundTo(kg * KG_TO_LB_FACTOR, 1);
}

export function lbToKgExact(lb: number): number {
  return roundTo(lb / KG_TO_LB_FACTOR, 1);
}

export function cmToInchesExact(cm: number): number {
  return roundTo(cm / INCH_TO_CM_FACTOR, 1);
}

export function inchesToCmExact(inches: number): number {
  return roundTo(inches * INCH_TO_CM_FACTOR, 1);
}

export function convertWeightForDisplay(kg: number, unitSystem: UnitSystem): number {
  return unitSystem === 'imperial' ? kgToLbExact(kg) : roundTo(kg, 1);
}

export function convertWeightToKg(value: number, unitSystem: UnitSystem): number {
  return unitSystem === 'imperial' ? lbToKgExact(value) : roundTo(value, 1);
}

export function getWeightUnitShort(unitSystem: UnitSystem, lang: LanguageCode): string {
  if (unitSystem === 'imperial') return lang === 'fa' ? 'پوند' : 'lbs';
  return lang === 'fa' ? 'کیلوگرم' : 'kg';
}

/* -------------------------------------------------------------------------- */
/*                         BMI / BMR / TDEE / 1RM / Volume                    */
/* -------------------------------------------------------------------------- */

export const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

export function isValidPositive(val: number | null | undefined): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val > 0;
}

export function classifyBmi(bmi: number): BmiCategory {
  if (bmi < 18.5) return 'underweight';
  if (bmi < 25) return 'normal';
  if (bmi < 30) return 'overweight';
  return 'obese';
}

/**
 * BMI = weight (kg) / [height (m)]^2
 * Never returns NaN or 0 for missing/invalid input.
 */
export function calculateBmi(
  weightKg: number | null | undefined,
  heightCm: number | null | undefined
): BmiResult {
  const missingFields: MissingMetricField[] = [];
  if (!isValidPositive(weightKg)) missingFields.push('weight');
  if (!isValidPositive(heightCm)) missingFields.push('height');

  if (missingFields.length > 0) {
    return { value: null, category: null, missingFields };
  }

  const heightM = (heightCm as number) / 100;
  const raw = (weightKg as number) / (heightM * heightM);
  if (!Number.isFinite(raw) || raw <= 0) {
    return { value: null, category: null, missingFields: ['weight', 'height'] };
  }

  const value = roundTo(raw, 1);
  return {
    value,
    category: classifyBmi(value),
    missingFields: [],
  };
}

/**
 * Basal Metabolic Rate using the Mifflin-St Jeor equation:
 * - Male:   10*weight(kg) + 6.25*height(cm) - 5*age + 5
 * - Female: 10*weight(kg) + 6.25*height(cm) - 5*age - 161
 * - Other / Prefer not to say: uses exact midpoint offset (-78) and flags isNeutralEstimate = true
 */
export function calculateBmrMifflinStJeor(params: {
  weightKg: number | null | undefined;
  heightCm: number | null | undefined;
  age: number | null | undefined;
  gender: GenderOption | null | undefined;
}): BmrResult {
  const missingFields: MissingMetricField[] = [];
  if (!isValidPositive(params.weightKg)) missingFields.push('weight');
  if (!isValidPositive(params.heightCm)) missingFields.push('height');
  if (!isValidPositive(params.age) || (params.age as number) < 10 || (params.age as number) > 120) {
    missingFields.push('age');
  }

  if (missingFields.length > 0) {
    return { value: null, isNeutralEstimate: false, missingFields };
  }

  const base =
    10 * (params.weightKg as number) +
    6.25 * (params.heightCm as number) -
    5 * (params.age as number);

  let offset = -78;
  let isNeutralEstimate = true;
  if (params.gender === 'male') {
    offset = 5;
    isNeutralEstimate = false;
  } else if (params.gender === 'female') {
    offset = -161;
    isNeutralEstimate = false;
  }

  const value = Math.round(base + offset);
  return {
    value: value > 0 && Number.isFinite(value) ? value : null,
    isNeutralEstimate,
    missingFields: [],
  };
}

/**
 * Total Daily Energy Expenditure = BMR * activity multiplier
 */
export function calculateTdee(
  bmrResult: BmrResult,
  activityLevel: ActivityLevel | null | undefined
): TdeeResult {
  const missingFields: MissingMetricField[] = [...bmrResult.missingFields];
  if (!activityLevel || !(activityLevel in ACTIVITY_MULTIPLIERS)) {
    missingFields.push('activityLevel');
  }

  if (bmrResult.value === null || !activityLevel || !(activityLevel in ACTIVITY_MULTIPLIERS)) {
    return {
      value: null,
      multiplier: null,
      activityLevel: activityLevel ?? null,
      missingFields,
    };
  }

  const multiplier = ACTIVITY_MULTIPLIERS[activityLevel];
  return {
    value: Math.round(bmrResult.value * multiplier),
    multiplier,
    activityLevel,
    missingFields: [],
  };
}

/**
 * Estimated One-Rep Max (1RM) using the Epley formula:
 * 1RM = weight * (1 + reps / 30)
 * Returns exact weight when reps === 1; null for invalid inputs.
 */
export function estimateOneRepMaxEpley(
  weight: number | null | undefined,
  reps: number | null | undefined
): number | null {
  if (!isValidPositive(weight) || !isValidPositive(reps)) return null;
  const r = Math.floor(reps);
  if (r <= 0) return null;
  if (r === 1) return roundTo(weight, 1);
  return roundTo(weight * (1 + r / 30), 1);
}

/**
 * Single strength entry volume = sets * reps * weight
 */
export function calculateSetVolume(sets: number, reps: number, weightKg: number): number {
  if (!isValidPositive(sets) || !isValidPositive(reps) || !isValidPositive(weightKg)) return 0;
  return roundTo(sets * reps * weightKg, 1);
}

/* -------------------------------------------------------------------------- */
/*                               Range Filtering                              */
/* -------------------------------------------------------------------------- */

export function getRangeStartDate(range: ProgressRange, today: Date = new Date()): Date | null {
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0, 0);
  switch (range) {
    case '7d':
      end.setDate(end.getDate() - 6);
      return end;
    case '30d':
      end.setDate(end.getDate() - 29);
      return end;
    case '90d':
      end.setDate(end.getDate() - 89);
      return end;
    case '6m':
      end.setDate(end.getDate() - 179);
      return end;
    case '1y':
      end.setDate(end.getDate() - 364);
      return end;
    case 'all':
      return null;
  }
}

export function isDateKeyInRange(
  dateKey: string,
  range: ProgressRange,
  today: Date = new Date()
): boolean {
  const start = getRangeStartDate(range, today);
  if (!start) return true;
  const d = parseLocalDateKey(dateKey);
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59, 999);
  return d >= start && d <= end;
}

/* -------------------------------------------------------------------------- */
/*                              Chart Series Builders                         */
/* -------------------------------------------------------------------------- */

export function buildWeightBmiSeries(
  weightEntries: readonly WeightEntry[],
  heightCm: number | null | undefined,
  range: ProgressRange,
  unitSystem: UnitSystem,
  today: Date = new Date()
): WeightBmiChartPoint[] {
  return [...weightEntries]
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.createdAt.localeCompare(b.createdAt))
    .filter((entry) => isValidPositive(entry.weightKg) && isDateKeyInRange(entry.dateKey, range, today))
    .map((entry) => {
      const bmiRes = calculateBmi(entry.weightKg, heightCm);
      return {
        id: entry.id,
        dateKey: entry.dateKey,
        weightKg: entry.weightKg,
        weightDisplay: convertWeightForDisplay(entry.weightKg, unitSystem),
        bmi: bmiRes.value,
        bmiCategory: bmiRes.category,
        note: entry.note,
      };
    });
}

export function buildStrengthProgressionSeries(
  strengthLogs: readonly StrengthLogEntry[],
  exerciseId: string,
  range: ProgressRange,
  unitSystem: UnitSystem,
  today: Date = new Date()
): StrengthChartPoint[] {
  const sorted = [...strengthLogs]
    .filter((l) => l.exerciseId === exerciseId && isValidPositive(l.weightKg) && isValidPositive(l.reps))
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.createdAt.localeCompare(b.createdAt));

  // Track best 1RM across ALL time to mark true PRs accurately even when filtered
  let allTimeBest1Rm = 0;
  const prIds = new Set<string>();
  for (const log of sorted) {
    const e1rm = estimateOneRepMaxEpley(log.weightKg, log.reps) ?? 0;
    if (e1rm > allTimeBest1Rm) {
      allTimeBest1Rm = e1rm;
      prIds.add(log.id);
    }
  }

  return sorted
    .filter((l) => isDateKeyInRange(l.dateKey, range, today))
    .map((log) => {
      const e1rmKg = estimateOneRepMaxEpley(log.weightKg, log.reps) ?? 0;
      return {
        id: log.id,
        dateKey: log.dateKey,
        estimated1RmKg: e1rmKg,
        estimated1RmDisplay: convertWeightForDisplay(e1rmKg, unitSystem),
        maxWeightKg: roundTo(log.weightKg, 1),
        maxWeightDisplay: convertWeightForDisplay(log.weightKg, unitSystem),
        reps: log.reps,
        sets: log.sets,
        isPr: prIds.has(log.id),
      };
    });
}

export function buildWeeklyVolumeSeries(
  strengthLogs: readonly StrengthLogEntry[],
  range: ProgressRange,
  unitSystem: UnitSystem,
  lang: LanguageCode,
  style: NumeralStyle,
  selectedMuscle: MuscleGroup | 'all' = 'all',
  today: Date = new Date()
): VolumeBarPoint[] {
  const filtered = strengthLogs.filter(
    (l) =>
      isDateKeyInRange(l.dateKey, range, today) &&
      (selectedMuscle === 'all' || l.muscleGroup === selectedMuscle)
  );

  // Determine number of weekly buckets for explicit windows
  const weeksCount =
    range === '7d' ? 1 : range === '30d' ? 5 : range === '90d' ? 12 : range === '6m' ? 12 : range === '1y' ? 12 : 0;

  if (weeksCount > 0 && range !== '6m' && range !== '1y') {
    const currentWeekStart = getWeekStart(today, lang);
    const buckets: VolumeBarPoint[] = [];

    for (let i = weeksCount - 1; i >= 0; i -= 1) {
      const start = new Date(currentWeekStart);
      start.setDate(currentWeekStart.getDate() - i * 7);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      end.setHours(23, 59, 59, 999);

      const startKey = toLocalDateKey(start);
      const endKey = toLocalDateKey(end);
      const matched = filtered.filter((l) => {
        const d = parseLocalDateKey(l.dateKey);
        return d >= start && d <= end;
      });

      const byMuscle: Partial<Record<MuscleGroup, number>> = {};
      let totalKg = 0;
      for (const l of matched) {
        const volKg = calculateSetVolume(l.sets, l.reps, l.weightKg);
        totalKg += volKg;
        const volDisp = convertWeightForDisplay(volKg, unitSystem);
        byMuscle[l.muscleGroup] = roundTo((byMuscle[l.muscleGroup] ?? 0) + volDisp, 1);
      }

      buckets.push({
        key: startKey,
        label: formatCalendarDate(start, lang, style, { month: 'short', day: 'numeric' }),
        startDateKey: startKey,
        endDateKey: endKey,
        totalVolumeKg: roundTo(totalKg, 1),
        totalVolumeDisplay: convertWeightForDisplay(totalKg, unitSystem),
        byMuscle,
        sessionCount: matched.length,
      });
    }

    return buckets;
  }

  // Group by YYYY-MM for 6m, 1y, and all
  const byMonth = new Map<string, StrengthLogEntry[]>();
  for (const log of filtered) {
    const mk = log.dateKey.slice(0, 7);
    const list = byMonth.get(mk);
    if (list) list.push(log);
    else byMonth.set(mk, [log]);
  }

  const keys = [...byMonth.keys()].sort();
  if (keys.length === 0) return [];

  return keys.map((mk) => {
    const [y, m] = mk.split('-').map(Number);
    const start = new Date(y, (m || 1) - 1, 1, 0, 0, 0, 0);
    const end = new Date(y, m || 1, 0, 23, 59, 59, 999);
    const matched = byMonth.get(mk) ?? [];
    const byMuscle: Partial<Record<MuscleGroup, number>> = {};
    let totalKg = 0;
    for (const l of matched) {
      const volKg = calculateSetVolume(l.sets, l.reps, l.weightKg);
      totalKg += volKg;
      const volDisp = convertWeightForDisplay(volKg, unitSystem);
      byMuscle[l.muscleGroup] = roundTo((byMuscle[l.muscleGroup] ?? 0) + volDisp, 1);
    }

    return {
      key: mk,
      label: formatCalendarDate(start, lang, style, { month: 'short', year: '2-digit' }),
      startDateKey: toLocalDateKey(start),
      endDateKey: toLocalDateKey(end),
      totalVolumeKg: roundTo(totalKg, 1),
      totalVolumeDisplay: convertWeightForDisplay(totalKg, unitSystem),
      byMuscle,
      sessionCount: matched.length,
    };
  });
}

export function computeWeeklyVolumeTotals(
  strengthLogs: readonly StrengthLogEntry[],
  lang: LanguageCode,
  today: Date = new Date()
): { totalKg: number; byMuscle: Partial<Record<MuscleGroup, number>> } {
  const weekStart = getWeekStart(today, lang);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 7);

  let totalKg = 0;
  const byMuscle: Partial<Record<MuscleGroup, number>> = {};

  for (const l of strengthLogs) {
    const d = parseLocalDateKey(l.dateKey);
    if (d >= weekStart && d < weekEnd) {
      const vol = calculateSetVolume(l.sets, l.reps, l.weightKg);
      totalKg += vol;
      byMuscle[l.muscleGroup] = roundTo((byMuscle[l.muscleGroup] ?? 0) + vol, 1);
    }
  }

  return { totalKg: roundTo(totalKg, 1), byMuscle };
}

/* -------------------------------------------------------------------------- */
/*                          Consistency & Heatmap Grid                        */
/* -------------------------------------------------------------------------- */

export function buildConsistencyHeatmap(
  historyItems: readonly UnifiedHistoryItem[],
  strengthLogs: readonly StrengthLogEntry[],
  weeks: number,
  lang: LanguageCode,
  today: Date = new Date()
): HeatmapDayCell[] {
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0, 0);
  const todayKey = toLocalDateKey(todayStart);
  const currentWeekStart = getWeekStart(todayStart, lang);

  const gridStart = new Date(currentWeekStart);
  gridStart.setDate(currentWeekStart.getDate() - (weeks - 1) * 7);

  const sessionsByDay = new Map<string, { count: number; durationMs: number }>();

  for (const item of historyItems) {
    const prev = sessionsByDay.get(item.dateKey) ?? { count: 0, durationMs: 0 };
    sessionsByDay.set(item.dateKey, {
      count: prev.count + 1,
      durationMs: prev.durationMs + Math.max(0, item.totalElapsedMs),
    });
  }

  // Count distinct days with logged strength sets if not already counted by timer/wod
  const strengthDates = new Set(strengthLogs.map((s) => s.dateKey));
  for (const dk of strengthDates) {
    if (!sessionsByDay.has(dk)) {
      sessionsByDay.set(dk, { count: 1, durationMs: 0 });
    }
  }

  const cells: HeatmapDayCell[] = [];
  const totalDays = weeks * 7;

  for (let i = 0; i < totalDays; i += 1) {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    const dk = toLocalDateKey(d);
    const info = sessionsByDay.get(dk);
    const sessionCount = info?.count ?? 0;
    const totalMinutes = Math.round((info?.durationMs ?? 0) / 60000);

    let intensity: HeatmapDayCell['intensity'] = 0;
    if (sessionCount >= 3 || totalMinutes >= 75) intensity = 4;
    else if (sessionCount >= 2 || totalMinutes >= 45) intensity = 3;
    else if (totalMinutes >= 20 || sessionCount === 1) intensity = totalMinutes >= 20 ? 2 : 1;

    cells.push({
      dateKey: dk,
      date: d,
      sessionCount,
      totalMinutes,
      intensity,
      isToday: dk === todayKey,
      isFuture: d > todayStart,
    });
  }

  return cells;
}

export function calculateConsistencyStats(
  historyItems: readonly UnifiedHistoryItem[],
  strengthLogs: readonly StrengthLogEntry[],
  weeklyTargetDays: number,
  lang: LanguageCode,
  today: Date = new Date()
): ConsistencyStats {
  const safeTarget = Math.min(7, Math.max(1, Math.round(weeklyTargetDays || 4)));
  const activeDates = new Set<string>();
  for (const item of historyItems) activeDates.add(item.dateKey);
  for (const log of strengthLogs) activeDates.add(log.dateKey);

  // Current week active days
  const weekStart = getWeekStart(today, lang);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 7);
  let weeklyCompletedDays = 0;
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    if (activeDates.has(toLocalDateKey(d))) weeklyCompletedDays += 1;
  }

  // Last 30 days consistency (planned = safeTarget * (30/7))
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0, 0);
  let activeDaysLast30 = 0;
  for (let i = 0; i < 30; i += 1) {
    const d = new Date(todayStart);
    d.setDate(todayStart.getDate() - i);
    if (activeDates.has(toLocalDateKey(d))) activeDaysLast30 += 1;
  }
  const monthlyPlannedDays = Math.max(1, Math.round((safeTarget * 30) / 7));

  // Day streak (allow today to be unlogged yet if yesterday was active)
  let currentDayStreak = 0;
  const startOffset = activeDates.has(toLocalDateKey(todayStart)) ? 0 : 1;
  for (let i = startOffset; i < 3650; i += 1) {
    const d = new Date(todayStart);
    d.setDate(todayStart.getDate() - i);
    if (activeDates.has(toLocalDateKey(d))) currentDayStreak += 1;
    else break;
  }

  // Longest day streak
  const sortedDates = [...activeDates].sort();
  let longestDayStreak = 0;
  let running = 0;
  let prevMs: number | null = null;
  for (const dk of sortedDates) {
    const ms = parseLocalDateKey(dk).getTime();
    if (prevMs !== null && Math.round((ms - prevMs) / 86400000) === 1) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > longestDayStreak) longestDayStreak = running;
    prevMs = ms;
  }

  // Consecutive weeks meeting weeklyTargetDays
  let currentWeekStreak = 0;
  for (let w = 0; w < 260; w += 1) {
    const ws = new Date(weekStart);
    ws.setDate(weekStart.getDate() - w * 7);
    let count = 0;
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(ws);
      d.setDate(ws.getDate() + i);
      if (activeDates.has(toLocalDateKey(d))) count += 1;
    }
    if (count >= safeTarget) {
      currentWeekStreak += 1;
    } else if (w === 0) {
      // Allow current week to be in progress
      continue;
    } else {
      break;
    }
  }

  return {
    weeklyPlannedDays: safeTarget,
    weeklyCompletedDays,
    weeklyRatePct: Math.min(100, Math.round((weeklyCompletedDays / safeTarget) * 100)),
    monthlyPlannedDays,
    monthlyCompletedDays: activeDaysLast30,
    monthlyRatePct: Math.min(100, Math.round((activeDaysLast30 / monthlyPlannedDays) * 100)),
    currentDayStreak,
    longestDayStreak,
    currentWeekStreak,
    activeDaysLast30,
  };
}

/* -------------------------------------------------------------------------- */
/*                           Comprehensive Summary                            */
/* -------------------------------------------------------------------------- */

export function computeBodyMetricsSummary(
  profile: UserProfile,
  historyItems: readonly UnifiedHistoryItem[],
  strengthLogs: readonly StrengthLogEntry[],
  lang: LanguageCode,
  today: Date = new Date()
): BodyMetricsSummary {
  const bmi = calculateBmi(profile.currentWeightKg, profile.heightCm);
  const bmr = calculateBmrMifflinStJeor({
    weightKg: profile.currentWeightKg,
    heightCm: profile.heightCm,
    age: profile.age,
    gender: profile.gender,
  });
  const tdee = calculateTdee(bmr, profile.activityLevel);
  const volume = computeWeeklyVolumeTotals(strengthLogs, lang, today);
  const consistency = calculateConsistencyStats(
    historyItems,
    strengthLogs,
    profile.weeklyGoalDays,
    lang,
    today
  );

  return {
    bmi,
    bmr,
    tdee,
    weeklyVolumeKg: volume.totalKg,
    weeklyVolumeByMuscle: volume.byMuscle,
    consistencyRatePct: consistency.weeklyRatePct,
    monthlyConsistencyRatePct: consistency.monthlyRatePct,
    currentStreakWeeks: consistency.currentWeekStreak,
    currentStreakDays: consistency.currentDayStreak,
    activeDaysLast30: consistency.activeDaysLast30,
  };
}

/* -------------------------------------------------------------------------- */
/*                         Typed Goals & Legacy Migration                     */
/* -------------------------------------------------------------------------- */

export interface GoalEvaluationContext {
  profile: UserProfile;
  weightEntries: readonly WeightEntry[];
  strengthLogs: readonly StrengthLogEntry[];
  historyItems: readonly UnifiedHistoryItem[];
  consistency: ConsistencyStats;
  lang: LanguageCode;
  today?: Date;
}

function estimateWeeksByPace(
  goal: TypedGoal,
  currentValue: number,
  remainingValue: number,
  context: GoalEvaluationContext
): number | null {
  if (remainingValue <= 0) return 0;
  const today = context.today ?? new Date();

  if (goal.type === GoalType.BODY_WEIGHT && context.weightEntries.length >= 2) {
    const sorted = [...context.weightEntries].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const days = Math.max(
      1,
      Math.round((parseLocalDateKey(last.dateKey).getTime() - parseLocalDateKey(first.dateKey).getTime()) / 86400000)
    );
    const firstVal = goal.unit === 'lbs' ? kgToLbExact(first.weightKg) : first.weightKg;
    const lastVal = goal.unit === 'lbs' ? kgToLbExact(last.weightKg) : last.weightKg;
    const deltaPerWeek = ((lastVal - firstVal) / days) * 7;

    if (goal.direction === 'lose' && deltaPerWeek < -0.05) {
      return roundTo(remainingValue / Math.abs(deltaPerWeek), 1);
    }
    if (goal.direction === 'gain' && deltaPerWeek > 0.05) {
      return roundTo(remainingValue / deltaPerWeek, 1);
    }
  }

  // Generic elapsed pace fallback (when baseline -> current moved in the right direction)
  const createdMs = new Date(goal.createdAt).getTime();
  const elapsedWeeks = Number.isFinite(createdMs)
    ? Math.max(0.5, (today.getTime() - createdMs) / (7 * 86400000))
    : 0;
  const progressMade = Math.abs(currentValue - goal.baselineValue);
  if (
    elapsedWeeks > 0 &&
    progressMade > 0 &&
    (goal.type === GoalType.STRENGTH_1RM ||
      goal.type === GoalType.CONSISTENCY_STREAK ||
      (goal.direction !== 'lose' && currentValue > goal.baselineValue) ||
      (goal.direction === 'lose' && currentValue < goal.baselineValue))
  ) {
    const weeklyPace = progressMade / elapsedWeeks;
    if (weeklyPace > 0.05) {
      const est = roundTo(remainingValue / weeklyPace, 1);
      return est <= 260 ? est : null;
    }
  }

  return null;
}

export function evaluateGoalProgress(
  goal: TypedGoal,
  context: GoalEvaluationContext
): GoalProgressSnapshot {
  const today = context.today ?? new Date();
  const todayKey = toLocalDateKey(today);
  const { profile, strengthLogs, historyItems, consistency, lang } = context;

  let currentValue = goal.currentValue;
  let hasData = true;

  switch (goal.type) {
    case GoalType.BODY_WEIGHT: {
      if (isValidPositive(profile.currentWeightKg)) {
        currentValue =
          goal.unit === 'lbs'
            ? kgToLbExact(profile.currentWeightKg)
            : roundTo(profile.currentWeightKg, 1);
      } else {
        hasData = false;
      }
      break;
    }
    case GoalType.BODY_BMI: {
      const bmi = calculateBmi(profile.currentWeightKg, profile.heightCm);
      if (bmi.value !== null) currentValue = bmi.value;
      else hasData = false;
      break;
    }
    case GoalType.STRENGTH_1RM: {
      const matching = strengthLogs.filter(
        (l) => !goal.exerciseId || l.exerciseId === goal.exerciseId
      );
      if (matching.length === 0) {
        hasData = false;
        currentValue = goal.baselineValue;
      } else {
        const bestKg = Math.max(
          ...matching.map((l) => estimateOneRepMaxEpley(l.weightKg, l.reps) ?? 0)
        );
        currentValue = goal.unit === 'lbs' ? kgToLbExact(bestKg) : roundTo(bestKg, 1);
      }
      break;
    }
    case GoalType.WEEKLY_FREQUENCY: {
      currentValue = consistency.weeklyCompletedDays;
      break;
    }
    case GoalType.TRAINING_VOLUME: {
      const weekly = computeWeeklyVolumeTotals(strengthLogs, lang, today);
      const rawKg = goal.muscleGroup
        ? (weekly.byMuscle[goal.muscleGroup] ?? 0)
        : weekly.totalKg;
      currentValue = goal.unit === 'lbs/week' ? kgToLbExact(rawKg) : roundTo(rawKg, 1);
      break;
    }
    case GoalType.CARDIO_DURATION: {
      const weekStart = getWeekStart(today, lang);
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekStart.getDate() + 7);
      const totalMs = historyItems.reduce((sum, item) => {
        const d = parseLocalDateKey(item.dateKey);
        return d >= weekStart && d < weekEnd ? sum + Math.max(0, item.totalElapsedMs) : sum;
      }, 0);
      currentValue = Math.round(totalMs / 60000);
      break;
    }
    case GoalType.CONSISTENCY_STREAK: {
      currentValue =
        goal.unit === 'weeks' ? consistency.currentWeekStreak : consistency.currentDayStreak;
      break;
    }
  }

  // Compute progress percentage & remaining distance
  let progressPct = 0;
  let remainingValue = 0;

  if (goal.type === GoalType.BODY_WEIGHT || goal.type === GoalType.BODY_BMI) {
    const inferredDir: GoalDirection =
      goal.direction ??
      (goal.targetValue < goal.baselineValue
        ? 'lose'
        : goal.targetValue > goal.baselineValue
          ? 'gain'
          : 'maintain');

    if (inferredDir === 'maintain') {
      const diff = Math.abs(currentValue - goal.targetValue);
      const tolerance = goal.type === GoalType.BODY_BMI ? 0.5 : goal.unit === 'lbs' ? 2 : 1;
      remainingValue = roundTo(Math.max(0, diff - tolerance), 1);
      progressPct = diff <= tolerance ? 100 : Math.max(0, Math.round((1 - diff / (tolerance * 5)) * 100));
    } else if (inferredDir === 'lose') {
      const totalSpan = goal.baselineValue - goal.targetValue;
      remainingValue = roundTo(Math.max(0, currentValue - goal.targetValue), 1);
      if (currentValue <= goal.targetValue) {
        progressPct = 100;
      } else if (totalSpan > 0) {
        progressPct = Math.max(
          0,
          Math.min(100, Math.round(((goal.baselineValue - currentValue) / totalSpan) * 100))
        );
      }
    } else {
      const totalSpan = goal.targetValue - goal.baselineValue;
      remainingValue = roundTo(Math.max(0, goal.targetValue - currentValue), 1);
      if (currentValue >= goal.targetValue) {
        progressPct = 100;
      } else if (totalSpan > 0) {
        progressPct = Math.max(
          0,
          Math.min(100, Math.round(((currentValue - goal.baselineValue) / totalSpan) * 100))
        );
      }
    }
  } else {
    const denom = Math.max(0.001, goal.targetValue);
    remainingValue = roundTo(Math.max(0, goal.targetValue - currentValue), 1);
    if (goal.baselineValue > 0 && goal.targetValue > goal.baselineValue && currentValue >= goal.baselineValue) {
      progressPct = Math.max(
        0,
        Math.min(
          100,
          Math.round(((currentValue - goal.baselineValue) / (goal.targetValue - goal.baselineValue)) * 100)
        )
      );
    } else {
      progressPct = Math.max(0, Math.min(100, Math.round((currentValue / denom) * 100)));
    }
  }

  let computedStatus: GoalStatus = goal.status;
  if (goal.status !== 'paused') {
    if (hasData && progressPct >= 100) {
      computedStatus = 'completed';
    } else if (goal.targetDate && goal.targetDate < todayKey) {
      computedStatus = 'overdue';
    } else {
      computedStatus = 'active';
    }
  }

  const estimatedWeeksRemaining =
    computedStatus === 'active' && hasData
      ? estimateWeeksByPace(goal, currentValue, remainingValue, context)
      : null;

  return {
    goal,
    currentValue: roundTo(currentValue, 1),
    hasData,
    progressPct,
    remainingValue,
    computedStatus,
    estimatedWeeksRemaining,
  };
}

/**
 * Migrates legacy UserProfile target fields (`targetWeightKg`, `weeklyGoalMode`,
 * `weeklyGoalMinutes`, `weeklyGoalDays`) into explicit typed goals.
 */
export function migrateLegacyGoalsFromProfile(profile: UserProfile): TypedGoal[] {
  const now = new Date().toISOString();
  const goals: TypedGoal[] = [];

  if (isValidPositive(profile.targetWeightKg)) {
    const current = isValidPositive(profile.currentWeightKg)
      ? profile.currentWeightKg
      : profile.targetWeightKg;
    const direction: GoalDirection =
      profile.targetWeightKg < current
        ? 'lose'
        : profile.targetWeightKg > current
          ? 'gain'
          : 'maintain';
    goals.push({
      id: 'legacy-body-weight',
      type: GoalType.BODY_WEIGHT,
      label: direction === 'lose' ? 'Target Weight Loss' : direction === 'gain' ? 'Target Weight Gain' : 'Maintain Body Weight',
      unit: 'kg',
      direction,
      baselineValue: roundTo(current, 1),
      currentValue: roundTo(current, 1),
      targetValue: roundTo(profile.targetWeightKg, 1),
      timeframeLabel: 'Migrated target',
      status: 'active',
      createdAt: profile.updatedAt || now,
      updatedAt: now,
    });
  }

  if (profile.weeklyGoalMode === 'days' && isValidPositive(profile.weeklyGoalDays)) {
    goals.push({
      id: 'legacy-weekly-days',
      type: GoalType.WEEKLY_FREQUENCY,
      label: 'Weekly Workout Days',
      unit: 'workouts/week',
      baselineValue: 0,
      currentValue: 0,
      targetValue: Math.min(7, Math.max(1, Math.round(profile.weeklyGoalDays))),
      timeframeLabel: 'Weekly',
      status: 'active',
      createdAt: profile.updatedAt || now,
      updatedAt: now,
    });
  } else if (isValidPositive(profile.weeklyGoalMinutes)) {
    goals.push({
      id: 'legacy-weekly-minutes',
      type: GoalType.CARDIO_DURATION,
      label: 'Weekly Training Duration',
      unit: 'min/week',
      baselineValue: 0,
      currentValue: 0,
      targetValue: Math.max(10, Math.round(profile.weeklyGoalMinutes)),
      timeframeLabel: 'Weekly',
      status: 'active',
      createdAt: profile.updatedAt || now,
      updatedAt: now,
    });
  }

  return goals;
}

/* -------------------------------------------------------------------------- */
/*                         History Filtering & Summaries                      */
/* -------------------------------------------------------------------------- */

export function filterHistoryItems(
  items: readonly UnifiedHistoryItem[],
  options: {
    range: ProgressRange;
    kind: 'all' | HistoryItemKind;
    muscleGroup: 'all' | MuscleGroup;
    query: string;
    strengthLogs: readonly StrengthLogEntry[];
    resolveTitle: (item: UnifiedHistoryItem) => string;
    today?: Date;
  }
): UnifiedHistoryItem[] {
  const q = options.query.trim().toLowerCase();
  const musclesByDate = new Map<string, Set<MuscleGroup>>();
  for (const s of options.strengthLogs) {
    const set = musclesByDate.get(s.dateKey) ?? new Set<MuscleGroup>();
    set.add(s.muscleGroup);
    musclesByDate.set(s.dateKey, set);
  }

  return items.filter((item) => {
    if (options.kind !== 'all' && item.kind !== options.kind) return false;
    if (!isDateKeyInRange(item.dateKey, options.range, options.today)) return false;

    if (options.muscleGroup !== 'all') {
      const musclesOnDay = musclesByDate.get(item.dateKey);
      const hasMuscle = musclesOnDay?.has(options.muscleGroup) ?? false;
      if (!hasMuscle) return false;
    }

    if (q) {
      const haystack = `${options.resolveTitle(item)} ${item.kind} ${item.challengeId ?? ''} ${item.timerMode ?? ''} ${item.titleBilingual?.en ?? ''} ${item.titleBilingual?.fa ?? ''}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

export function computeSessionSummaryStats(
  item: UnifiedHistoryItem,
  strengthLogs: readonly StrengthLogEntry[],
  fastestChallengeIds: {
    deckOfPainMs: number | null;
    fiveHundredMs: number | null;
    persianPushUpMs: number | null;
  }
): SessionSummaryStats {
  const dayLogs = strengthLogs.filter((l) => l.dateKey === item.dateKey);
  const totalVolumeKg = roundTo(
    dayLogs.reduce((sum, l) => sum + calculateSetVolume(l.sets, l.reps, l.weightKg), 0),
    1
  );
  const totalSets =
    item.completedUnits > 0
      ? item.completedUnits
      : dayLogs.reduce((sum, l) => sum + l.sets, 0);

  const muscleGroups = [...new Set(dayLogs.map((l) => l.muscleGroup))];

  let hasPr = false;
  if (
    item.kind === 'challenge' &&
    item.totalUnits > 0 &&
    item.completedUnits >= item.totalUnits &&
    item.totalElapsedMs > 0
  ) {
    if (item.challengeId === 'deck-of-pain' && item.totalElapsedMs === fastestChallengeIds.deckOfPainMs) {
      hasPr = true;
    }
    if (item.challengeId === 'five-hundred' && item.totalElapsedMs === fastestChallengeIds.fiveHundredMs) {
      hasPr = true;
    }
    if (item.challengeId === 'persian-push-up' && item.totalElapsedMs === fastestChallengeIds.persianPushUpMs) {
      hasPr = true;
    }
  }

  return {
    durationMs: Math.max(0, item.totalElapsedMs),
    totalVolumeKg,
    totalSets,
    hasPr,
    muscleGroups,
  };
}
