import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ChallengeLogEntry } from '../challenges/types';
import type { WorkoutLogEntry } from '../wods/types';
import {
  ALL_CHALLENGE_IDS,
  buildProgressSeries,
  buildWeeklyCalendar,
  cmToInches,
  computeBmi,
  computeChallengeStats,
  computeWeeklyDurationStats,
  getBmiCategory,
  getDailyChallengeId,
  inchesToCm,
  kgToLb,
  lbToKg,
  unifyHistoryLogs,
} from './analytics';

describe('Phase 6 Dashboard & Profile Analytics', () => {
  it('rotates daily challenge deterministically per calendar date', () => {
    const d1 = new Date(2026, 11, 29, 8, 0);
    const d1Later = new Date(2026, 11, 29, 23, 30);
    assert.equal(getDailyChallengeId(d1), getDailyChallengeId(d1Later));
    assert.ok(ALL_CHALLENGE_IDS.includes(getDailyChallengeId(d1)));
  });

  it('computes BMI and exact category thresholds', () => {
    assert.equal(computeBmi(null, 180), null);
    assert.equal(computeBmi(80, 0), null);
    assert.equal(computeBmi(80, 180), 24.7);
    assert.equal(getBmiCategory(18.4), 'underweight');
    assert.equal(getBmiCategory(18.5), 'normal');
    assert.equal(getBmiCategory(24.9), 'normal');
    assert.equal(getBmiCategory(25.0), 'overweight');
    assert.equal(getBmiCategory(29.9), 'overweight');
    assert.equal(getBmiCategory(30.0), 'obese');
  });

  it('converts metric and imperial body metrics accurately', () => {
    assert.ok(Math.abs(lbToKg(kgToLb(75)) - 75) < 0.2);
    assert.ok(Math.abs(inchesToCm(cmToInches(178)) - 178) < 0.4);
  });

  it('aggregates weekly calendar, duration delta, and goal progress', () => {
    const today = new Date(2026, 11, 29, 12, 0); // Tuesday
    const workouts: WorkoutLogEntry[] = [
      {
        id: 'w1',
        wodId: 'cindy',
        wodTitle: { en: 'Cindy', fa: 'سیندی' },
        source: 'library',
        category: 'crossfit_verified',
        difficulty: 'intermediate',
        format: 'amrap',
        startedAt: '2026-12-29T10:00:00.000Z',
        endedAt: '2026-12-29T10:20:00.000Z',
        totalElapsedMs: 20 * 60000,
        roundsCompleted: 12,
        splits: [],
      },
      {
        id: 'w2',
        wodId: 'quick-1',
        wodTitle: { en: 'Quick 15', fa: 'سریع ۱۵' },
        source: 'quick-generator',
        category: 'custom',
        difficulty: 'beginner',
        format: 'for_time',
        startedAt: '2026-12-22T10:00:00.000Z', // Previous Tuesday
        endedAt: '2026-12-22T10:10:00.000Z',
        totalElapsedMs: 10 * 60000,
        roundsCompleted: 3,
        splits: [],
      },
    ];
    const unified = unifyHistoryLogs(workouts, [], []);
    assert.equal(unified.length, 2);
    assert.equal(unified[0].kind, 'wod');
    assert.equal(unified[1].kind, 'quick');

    const week = buildWeeklyCalendar(unified, 'en', today);
    assert.equal(week.length, 7);
    assert.equal(week.filter((d) => d.items.length > 0).length, 1);

    const stats = computeWeeklyDurationStats(
      unified,
      { weeklyGoalMode: 'minutes', weeklyGoalMinutes: 40, weeklyGoalDays: 4 },
      'en',
      today
    );
    assert.equal(stats.currentWeekMs, 20 * 60000);
    assert.equal(stats.previousWeekMs, 10 * 60000);
    assert.equal(stats.deltaPct, 100);
    assert.equal(stats.goalPct, 50);

    const series7 = buildProgressSeries(unified, '7d', 'en', 'en', today);
    assert.equal(series7.length, 7);
    assert.equal(series7[6].durationMin, 20);
  });

  it('tracks fastest PRs only for fully completed challenges', () => {
    const logs: ChallengeLogEntry[] = [
      {
        id: 'c1',
        challengeId: 'deck-of-pain',
        startedAt: '2026-12-01T10:00:00.000Z',
        endedAt: '2026-12-01T10:30:00.000Z',
        totalElapsedMs: 1800000,
        totalReps: 396,
        completedUnits: 52,
        totalUnits: 52,
        splits: [],
      },
      {
        id: 'c2',
        challengeId: 'deck-of-pain',
        startedAt: '2026-12-10T10:00:00.000Z',
        endedAt: '2026-12-10T10:10:00.000Z',
        totalElapsedMs: 600000,
        totalReps: 100,
        completedUnits: 12,
        totalUnits: 52, // Early finish — must NOT overwrite PR!
        splits: [],
      },
      {
        id: 'c3',
        challengeId: 'five-hundred',
        startedAt: '2026-12-15T10:00:00.000Z',
        endedAt: '2026-12-15T10:25:00.000Z',
        totalElapsedMs: 1500000,
        totalReps: 500,
        completedUnits: 22,
        totalUnits: 22,
        splits: [],
      },
      {
        id: 'c4',
        challengeId: 'persian-push-up',
        startedAt: '2026-12-20T10:00:00.000Z',
        endedAt: '2026-12-20T10:12:00.000Z',
        totalElapsedMs: 720000,
        totalReps: 66,
        completedUnits: 11,
        totalUnits: 11,
        splits: [],
      },
    ];
    const stats = computeChallengeStats(logs);
    assert.equal(stats.totalCompleted, 4);
    assert.equal(stats.countsById['deck-of-pain'], 2);
    assert.equal(stats.fastestDeckOfPainMs, 1800000);
    assert.equal(stats.fastestFiveHundredMs, 1500000);
    assert.equal(stats.fastestPersianPushUpMs, 720000);
    assert.equal(stats.recentPrs.length, 3);
  });
});
