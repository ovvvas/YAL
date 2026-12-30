import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  estimateRoutineDurationMin,
  getEffectiveDayPlan,
  getOrderedWeekDays,
  hasSevenConsecutiveWorkoutDays,
  moveDayWorkoutToNext,
  removeRoutineFromSchedules,
  reorderExercises,
  routineToWod,
  swapScheduledDays,
} from './routineUtils';
import { createSeedRoutines, createSeedSchedule } from './seedRoutines';

describe('routineUtils', () => {
  it('orders week days properly for Saturday, Sunday, and Monday starts', () => {
    assert.deepEqual(getOrderedWeekDays(6), [6, 0, 1, 2, 3, 4, 5]);
    assert.deepEqual(getOrderedWeekDays(0), [0, 1, 2, 3, 4, 5, 6]);
    assert.deepEqual(getOrderedWeekDays(1), [1, 2, 3, 4, 5, 6, 0]);
  });

  it('estimates routine duration and handles empty exercise list', () => {
    assert.equal(estimateRoutineDurationMin([]), 0);
    const [push] = createSeedRoutines();
    const est = estimateRoutineDurationMin(push.exercises);
    assert.ok(est >= 20 && est <= 60);
  });

  it('reorders exercises and normalizes order indices', () => {
    const [push] = createSeedRoutines();
    const firstId = push.exercises[0].id;
    const reordered = reorderExercises(push.exercises, 0, 2);
    assert.equal(reordered[2].id, firstId);
    assert.deepEqual(reordered.map((e) => e.order), [0, 1, 2, 3, 4]);
  });

  it('detects 7 consecutive workout days warning cleanly', () => {
    const balanced = createSeedSchedule(1);
    assert.equal(hasSevenConsecutiveWorkoutDays(balanced), false);

    const overloaded = {
      ...balanced,
      days: balanced.days.map((d) => ({
        ...d,
        dayType: 'workout' as const,
        routineIds: ['seed-ppl-push'],
      })),
    };
    assert.equal(hasSevenConsecutiveWorkoutDays(overloaded), true);
  });

  it('applies single-day override without modifying recurring weekly template', () => {
    const sch = createSeedSchedule(1);
    const withOverride = {
      ...sch,
      overrides: {
        '2026-12-28': {
          dayOfWeek: 1 as const,
          dayType: 'rest' as const,
          routineIds: [],
          notes: 'Traveling today',
        },
      },
    };
    const effective = getEffectiveDayPlan(withOverride, '2026-12-28');
    assert.equal(effective.dayType, 'rest');
    // Next Monday reverts to template workout
    const nextMon = getEffectiveDayPlan(withOverride, '2027-01-04');
    assert.equal(nextMon.dayType, 'workout');
    assert.deepEqual(nextMon.routineIds, ['seed-ppl-push']);
  });

  it('cascades routine deletion across recurring days and overrides safely', () => {
    const sch = createSeedSchedule(1);
    const withOverride = {
      ...sch,
      overrides: {
        '2026-12-28': {
          dayOfWeek: 1 as const,
          dayType: 'workout' as const,
          routineIds: ['seed-ppl-push'],
        },
      },
    };
    const [cleaned] = removeRoutineFromSchedules([withOverride], 'seed-ppl-push');
    assert.equal(cleaned.days.find((d) => d.dayOfWeek === 1)?.dayType, 'rest');
    assert.deepEqual(cleaned.days.find((d) => d.dayOfWeek === 1)?.routineIds, []);
    assert.equal(cleaned.overrides?.['2026-12-28'].dayType, 'rest');
  });

  it('swaps days and moves workout to next day cleanly', () => {
    const sch = createSeedSchedule(1);
    const swapped = swapScheduledDays(sch, 1, 3);
    assert.equal(swapped.days.find((d) => d.dayOfWeek === 1)?.dayType, 'active_recovery');
    assert.equal(swapped.days.find((d) => d.dayOfWeek === 3)?.dayType, 'workout');

    const moved = moveDayWorkoutToNext(sch, 1);
    assert.equal(moved.days.find((d) => d.dayOfWeek === 1)?.dayType, 'rest');
    assert.ok(moved.days.find((d) => d.dayOfWeek === 2)?.routineIds.includes('seed-ppl-push'));
  });

  it('converts a WorkoutRoutine into a playable Wod', () => {
    const [push] = createSeedRoutines();
    const wod = routineToWod(push, new Map());
    assert.equal(wod.category, 'custom');
    assert.equal(wod.blocks.length, push.exercises.length);
  });
});
