import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SEED_EXERCISES } from '../../exercises/seedExercises';
import {
  ALLOWED_PLANK_IDS,
  ALLOWED_PUSHUP_IDS,
  computeChallengeTotals,
  flattenDaySteps,
  getAll30DayPlans,
  getDayTotals,
  getScaledDayPlan,
  isPlankExercise,
  isPushUpExercise,
  type IranianScalingLevel,
} from './iranianPushupChallenge';

const SEED_BY_ID = new Map(SEED_EXERCISES.map((ex) => [ex.id, ex]));

const FORBIDDEN_TERMS = [
  'squat',
  'burpee',
  'sit-up',
  'sit up',
  'crunch',
  'lunge',
  'jumping jack',
  'mountain climber',
  'deadlift',
  'pull-up',
  'chin-up',
  'dip',
  'اسکوات',
  'برپی',
  'درازنشست',
  'کرانچ',
  'لانج',
  'پروانه',
  'کوهنورد',
  'ددلیفت',
  'بارفیکس',
  'دیپ',
];

describe('Iranian Push-up Challenge (Strict Push-up & Plank Only)', () => {
  it('ensures every whitelisted ID exists in SEED_EXERCISES with zero overlap', () => {
    const pushSet = new Set(ALLOWED_PUSHUP_IDS);
    const plankSet = new Set(ALLOWED_PLANK_IDS);

    for (const id of ALLOWED_PUSHUP_IDS) {
      const ex = SEED_BY_ID.get(id);
      assert.ok(ex, `Missing push-up seed exercise: ${id}`);
      assert.equal(plankSet.has(id), false, `Overlap detected for ${id}`);
      assert.equal(isPushUpExercise(ex), true);
      assert.equal(isPlankExercise(ex), false);
    }

    for (const id of ALLOWED_PLANK_IDS) {
      const ex = SEED_BY_ID.get(id);
      assert.ok(ex, `Missing plank seed exercise: ${id}`);
      assert.equal(pushSet.has(id), false, `Overlap detected for ${id}`);
      assert.equal(isPlankExercise(ex), true);
      assert.equal(isPushUpExercise(ex), false);
    }
  });

  it('strictly excludes squats, burpees, sit-ups, crunches, lunges, and unrelated moves', () => {
    const forbiddenIds = [
      'bw-air-squat',
      'bw-burpee',
      'bw-sit-up',
      'bw-crunch',
      'bw-reverse-lunge',
      'bw-jumping-jack',
      'bw-mountain-climber',
      'pb-strict-pull-up',
      'bw-tricep-dip-bench',
      'bw-wall-sit',
      'bw-glute-bridge',
    ];
    for (const id of forbiddenIds) {
      const ex = SEED_BY_ID.get(id);
      assert.ok(ex, `Expected seed exercise ${id} to exist`);
      assert.equal(isPushUpExercise(ex), false, `${id} must NOT be accepted as push-up`);
      assert.equal(isPlankExercise(ex), false, `${id} must NOT be accepted as plank`);
    }
  });

  it('covers all 30 days across all 3 levels using ONLY push-up and plank variations', () => {
    const levels: IranianScalingLevel[] = ['beginner', 'intermediate', 'advanced'];

    for (const level of levels) {
      const plans = getAll30DayPlans(level);
      assert.equal(plans.length, 30);

      plans.forEach((plan, idx) => {
        assert.equal(plan.day, idx + 1);
        assert.ok(plan.warmup.length >= 1, `Day ${plan.day} missing warmup`);
        assert.ok(plan.main.length >= 1, `Day ${plan.day} missing main block`);
        assert.ok(plan.finisher.length >= 1, `Day ${plan.day} missing finisher`);

        const titleText = `${plan.title.en} ${plan.title.fa} ${plan.focus.en} ${plan.focus.fa}`.toLowerCase();
        for (const term of FORBIDDEN_TERMS) {
          assert.equal(titleText.includes(term), false, `Forbidden term "${term}" in Day ${plan.day} text`);
        }

        const allSlots = [...plan.warmup, ...plan.main, ...plan.finisher];
        for (const slot of allSlots) {
          const ex = SEED_BY_ID.get(slot.exerciseId);
          assert.ok(ex, `Day ${plan.day} (${level}) uses unknown exercise: ${slot.exerciseId}`);
          if (slot.kind === 'pushup') {
            assert.equal(isPushUpExercise(ex), true, `${slot.exerciseId} must be a push-up`);
            assert.ok((slot.reps ?? 0) > 0, `Push-up slot on day ${plan.day} must have reps > 0`);
          } else {
            assert.equal(isPlankExercise(ex), true, `${slot.exerciseId} must be a plank`);
            assert.ok((slot.holdSec ?? 0) >= 15, `Plank slot on day ${plan.day} must have holdSec >= 15`);
          }
          const exText = `${ex.id} ${ex.name.en} ${ex.name.fa}`.toLowerCase();
          for (const term of FORBIDDEN_TERMS) {
            assert.equal(exText.includes(term), false, `Forbidden term "${term}" in exercise ${ex.id}`);
          }
        }

        const steps = flattenDaySteps(plan);
        assert.ok(steps.length >= allSlots.length);
      });
    }
  });

  it('scales volume progressively across beginner, intermediate, and advanced', () => {
    const days = Array.from({ length: 30 }, (_, i) => i + 1);
    const beg = computeChallengeTotals(days, 'beginner');
    const mid = computeChallengeTotals(days, 'intermediate');
    const adv = computeChallengeTotals(days, 'advanced');

    assert.equal(beg.completedCount, 30);
    assert.ok(beg.totalPushUpReps < mid.totalPushUpReps);
    assert.ok(mid.totalPushUpReps < adv.totalPushUpReps);
    assert.ok(beg.totalPlankSec < mid.totalPlankSec);
    assert.ok(mid.totalPlankSec < adv.totalPlankSec);

    // Day 30 finale is meaningful across every tier
    const day30Mid = getDayTotals(getScaledDayPlan(30, 'intermediate'));
    assert.ok(day30Mid.totalPushUpReps >= 30);
    assert.ok(day30Mid.totalPlankSec >= 180);
  });
});
