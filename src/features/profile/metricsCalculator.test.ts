import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildConsistencyHeatmap,
  buildStrengthProgressionSeries,
  buildWeeklyVolumeSeries,
  buildWeightBmiSeries,
  calculateBmi,
  calculateBmrMifflinStJeor,
  calculateConsistencyStats,
  calculateSetVolume,
  calculateTdee,
  classifyBmi,
  cmToInchesExact,
  estimateOneRepMaxEpley,
  evaluateGoalProgress,
  inchesToCmExact,
  kgToLbExact,
  lbToKgExact,
  migrateLegacyGoalsFromProfile,
} from './metricsCalculator';
import {
  GoalType,
  type StrengthLogEntry,
  type TypedGoal,
  type UnifiedHistoryItem,
  type UserProfile,
  type WeightEntry,
} from './types';

function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    displayName: 'Test Athlete',
    heightCm: 180,
    currentWeightKg: 80,
    targetWeightKg: 75,
    age: 30,
    gender: 'male',
    activityLevel: 'moderate',
    fitnessGoal: 'Strength & lean mass',
    weeklyGoalMode: 'days',
    weeklyGoalMinutes: 180,
    weeklyGoalDays: 4,
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

describe('metricsCalculator', () => {
  it('converts metric and imperial units accurately', () => {
    assert.ok(Math.abs(lbToKgExact(kgToLbExact(82.5)) - 82.5) <= 0.1);
    assert.ok(Math.abs(inchesToCmExact(cmToInchesExact(178)) - 178) <= 0.2);
  });

  it('calculates BMI and classifies categories safely without NaN', () => {
    const missing = calculateBmi(null, 180);
    assert.equal(missing.value, null);
    assert.equal(missing.category, null);
    assert.deepEqual(missing.missingFields, ['weight']);

    const zeroHeight = calculateBmi(80, 0);
    assert.equal(zeroHeight.value, null);
    assert.deepEqual(zeroHeight.missingFields, ['height']);

    const normal = calculateBmi(75, 180);
    assert.equal(normal.value, 23.1);
    assert.equal(normal.category, 'normal');

    assert.equal(classifyBmi(18.4), 'underweight');
    assert.equal(classifyBmi(18.5), 'normal');
    assert.equal(classifyBmi(24.9), 'normal');
    assert.equal(classifyBmi(25.0), 'overweight');
    assert.equal(classifyBmi(29.9), 'overweight');
    assert.equal(classifyBmi(30.0), 'obese');
  });

  it('calculates Mifflin-St Jeor BMR and TDEE accurately', () => {
    // Male: 10*80 + 6.25*180 - 5*30 + 5 = 800 + 1125 - 150 + 5 = 1780
    const maleBmr = calculateBmrMifflinStJeor({
      weightKg: 80,
      heightCm: 180,
      age: 30,
      gender: 'male',
    });
    assert.equal(maleBmr.value, 1780);
    assert.equal(maleBmr.isNeutralEstimate, false);

    // Female: 10*60 + 6.25*165 - 5*28 - 161 = 600 + 1031.25 - 140 - 161 = 1330.25 -> 1330
    const femaleBmr = calculateBmrMifflinStJeor({
      weightKg: 60,
      heightCm: 165,
      age: 28,
      gender: 'female',
    });
    assert.equal(femaleBmr.value, 1330);
    assert.equal(femaleBmr.isNeutralEstimate, false);

    // Neutral midpoint when gender is not specified: -78
    const neutralBmr = calculateBmrMifflinStJeor({
      weightKg: 80,
      heightCm: 180,
      age: 30,
      gender: 'prefer-not-to-say',
    });
    assert.equal(neutralBmr.value, 1697);
    assert.equal(neutralBmr.isNeutralEstimate, true);

    // Missing fields return null cleanly
    const incomplete = calculateBmrMifflinStJeor({
      weightKg: 80,
      heightCm: null,
      age: null,
      gender: 'male',
    });
    assert.equal(incomplete.value, null);
    assert.deepEqual(incomplete.missingFields, ['height', 'age']);

    // TDEE = 1780 * 1.55 = 2759
    const tdee = calculateTdee(maleBmr, 'moderate');
    assert.equal(tdee.value, 2759);
    assert.equal(tdee.multiplier, 1.55);

    const missingActivity = calculateTdee(maleBmr, undefined);
    assert.equal(missingActivity.value, null);
    assert.ok(missingActivity.missingFields.includes('activityLevel'));
  });

  it('calculates Epley 1RM and training volume', () => {
    assert.equal(estimateOneRepMaxEpley(100, 1), 100);
    assert.equal(estimateOneRepMaxEpley(100, 3), 110);
    assert.equal(estimateOneRepMaxEpley(100, 10), 133.3);
    assert.equal(estimateOneRepMaxEpley(0, 10), null);
    assert.equal(estimateOneRepMaxEpley(100, 0), null);
    assert.equal(calculateSetVolume(4, 10, 60), 2400);
    assert.equal(calculateSetVolume(0, 10, 60), 0);
  });

  it('builds weight/BMI, strength progression, and weekly volume chart series', () => {
    const today = new Date(2026, 11, 29, 12, 0);
    const weights: WeightEntry[] = [
      { id: 'w1', dateKey: '2026-12-10', weightKg: 82, createdAt: '2026-12-10T08:00:00.000Z' },
      { id: 'w2', dateKey: '2026-12-28', weightKg: 80, createdAt: '2026-12-28T08:00:00.000Z' },
    ];
    const bmiSeriesImperial = buildWeightBmiSeries(weights, 180, '30d', 'imperial', today);
    assert.equal(bmiSeriesImperial.length, 2);
    assert.ok(bmiSeriesImperial[1].weightDisplay > 170);
    assert.equal(bmiSeriesImperial[1].bmi, 24.7);

    const strengthLogs: StrengthLogEntry[] = [
      {
        id: 's1',
        dateKey: '2026-12-15',
        exerciseId: 'bench-press',
        exerciseName: { en: 'Bench Press', fa: 'پرس سینه' },
        muscleGroup: 'chest',
        sets: 4,
        reps: 5,
        weightKg: 80,
        createdAt: '2026-12-15T10:00:00.000Z',
      },
      {
        id: 's2',
        dateKey: '2026-12-28',
        exerciseId: 'bench-press',
        exerciseName: { en: 'Bench Press', fa: 'پرس سینه' },
        muscleGroup: 'chest',
        sets: 4,
        reps: 5,
        weightKg: 85,
        createdAt: '2026-12-28T10:00:00.000Z',
      },
    ];
    const prog = buildStrengthProgressionSeries(strengthLogs, 'bench-press', '30d', 'metric', today);
    assert.equal(prog.length, 2);
    assert.equal(prog[0].isPr, true);
    assert.equal(prog[1].isPr, true);
    assert.ok(prog[1].estimated1RmKg > prog[0].estimated1RmKg);

    const vol = buildWeeklyVolumeSeries(strengthLogs, '30d', 'metric', 'en', 'en', 'all', today);
    assert.equal(vol.length, 5);
    const totalVol = vol.reduce((sum, v) => sum + v.totalVolumeKg, 0);
    assert.equal(totalVol, 4 * 5 * 80 + 4 * 5 * 85);
  });

  it('builds consistency heatmap and streak stats', () => {
    const today = new Date(2026, 11, 29, 12, 0);
    const history: UnifiedHistoryItem[] = [
      '2026-12-27',
      '2026-12-28',
      '2026-12-29',
    ].map((dk, i) => ({
      id: `h${i}`,
      kind: 'wod',
      dateKey: dk,
      startedAt: `${dk}T10:00:00.000Z`,
      endedAt: `${dk}T10:30:00.000Z`,
      totalElapsedMs: 30 * 60000,
      totalReps: 0,
      completedUnits: 3,
      totalUnits: 3,
    }));

    const heatmap = buildConsistencyHeatmap(history, [], 4, 'en', today);
    assert.equal(heatmap.length, 28);
    assert.ok(heatmap.some((c) => c.dateKey === '2026-12-29' && c.isToday && c.intensity > 0));

    const stats = calculateConsistencyStats(history, [], 4, 'en', today);
    assert.equal(stats.currentDayStreak, 3);
    assert.equal(stats.longestDayStreak, 3);
    assert.equal(stats.activeDaysLast30, 3);
  });

  it('evaluates typed goals accurately across directions and overdue/completed statuses', () => {
    const today = new Date(2026, 11, 29, 12, 0);
    const profile = makeProfile({ currentWeightKg: 77, targetWeightKg: 75 });
    const weights: WeightEntry[] = [
      { id: 'w1', dateKey: '2026-12-01', weightKg: 81, createdAt: '2026-12-01T08:00:00.000Z' },
      { id: 'w2', dateKey: '2026-12-29', weightKg: 77, createdAt: '2026-12-29T08:00:00.000Z' },
    ];
    const consistency = calculateConsistencyStats([], [], 4, 'en', today);

    const loseGoal: TypedGoal = {
      id: 'g1',
      type: GoalType.BODY_WEIGHT,
      label: 'Cut to 75 kg',
      unit: 'kg',
      direction: 'lose',
      baselineValue: 81,
      currentValue: 81,
      targetValue: 75,
      status: 'active',
      createdAt: '2026-12-01T08:00:00.000Z',
      updatedAt: '2026-12-01T08:00:00.000Z',
    };

    const loseSnap = evaluateGoalProgress(loseGoal, {
      profile,
      weightEntries: weights,
      strengthLogs: [],
      historyItems: [],
      consistency,
      lang: 'en',
      today,
    });
    assert.equal(loseSnap.currentValue, 77);
    assert.equal(loseSnap.progressPct, 67);
    assert.equal(loseSnap.remainingValue, 2);
    assert.equal(loseSnap.computedStatus, 'active');
    assert.ok(loseSnap.estimatedWeeksRemaining !== null && loseSnap.estimatedWeeksRemaining > 0);

    // Overdue goal check
    const overdueGoal: TypedGoal = {
      ...loseGoal,
      id: 'g2',
      targetDate: '2026-12-20',
    };
    const overdueSnap = evaluateGoalProgress(overdueGoal, {
      profile,
      weightEntries: weights,
      strengthLogs: [],
      historyItems: [],
      consistency,
      lang: 'en',
      today,
    });
    assert.equal(overdueSnap.computedStatus, 'overdue');

    // Completed strength 1RM goal check
    const strengthLogs: StrengthLogEntry[] = [
      {
        id: 's1',
        dateKey: '2026-12-28',
        exerciseId: 'squat',
        exerciseName: { en: 'Squat', fa: 'اسکوات' },
        muscleGroup: 'quads',
        sets: 5,
        reps: 5,
        weightKg: 100, // 1RM = 116.7 kg
        createdAt: '2026-12-28T10:00:00.000Z',
      },
    ];
    const strengthGoal: TypedGoal = {
      id: 'g3',
      type: GoalType.STRENGTH_1RM,
      label: 'Squat 1RM',
      unit: 'kg',
      exerciseId: 'squat',
      exerciseName: { en: 'Squat', fa: 'اسکوات' },
      baselineValue: 100,
      currentValue: 100,
      targetValue: 115,
      status: 'active',
      createdAt: '2026-12-01T08:00:00.000Z',
      updatedAt: '2026-12-01T08:00:00.000Z',
    };
    const strengthSnap = evaluateGoalProgress(strengthGoal, {
      profile,
      weightEntries: weights,
      strengthLogs,
      historyItems: [],
      consistency,
      lang: 'en',
      today,
    });
    assert.equal(strengthSnap.currentValue, 116.7);
    assert.equal(strengthSnap.progressPct, 100);
    assert.equal(strengthSnap.computedStatus, 'completed');
  });

  it('migrates legacy UserProfile targets into typed goals', () => {
    const daysProfile = makeProfile({ targetWeightKg: 75, weeklyGoalMode: 'days', weeklyGoalDays: 4 });
    const migratedDays = migrateLegacyGoalsFromProfile(daysProfile);
    assert.equal(migratedDays.length, 2);
    assert.equal(migratedDays[0].type, GoalType.BODY_WEIGHT);
    assert.equal(migratedDays[0].direction, 'lose');
    assert.equal(migratedDays[1].type, GoalType.WEEKLY_FREQUENCY);
    assert.equal(migratedDays[1].targetValue, 4);

    const minsProfile = makeProfile({ targetWeightKg: null, weeklyGoalMode: 'minutes', weeklyGoalMinutes: 150 });
    const migratedMins = migrateLegacyGoalsFromProfile(minsProfile);
    assert.equal(migratedMins.length, 1);
    assert.equal(migratedMins[0].type, GoalType.CARDIO_DURATION);
    assert.equal(migratedMins[0].targetValue, 150);
  });
});
