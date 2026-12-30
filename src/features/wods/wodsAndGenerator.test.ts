import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CORE_EQUIPMENT } from '../equipment/catalog';
import { isExerciseAvailable } from '../exercises/exerciseService';
import { SEED_EXERCISES } from '../exercises/seedExercises';
import {
  classifyMovementPattern,
  generateQuickWorkout,
  type QuickDuration,
  type QuickFocus,
} from '../quick-workout/generator';
import { SEED_WODS } from './seedWods';
import { isWodCompatible, queryWods } from './wodService';
import { wodToTimerConfig } from './wodTimerMapper';

const EXERCISE_BY_ID = new Map(SEED_EXERCISES.map((ex) => [ex.id, ex]));

describe('WOD Library Integrity & Timer Mapping', () => {
  it('references only valid exercise IDs from Phase 3 seed dataset', () => {
    for (const wod of SEED_WODS) {
      assert.ok(wod.blocks.length >= 2, `WOD ${wod.id} should have at least 2 blocks`);
      for (const block of wod.blocks) {
        assert.ok(
          EXERCISE_BY_ID.has(block.exerciseId),
          `WOD ${wod.id} references unknown exerciseId "${block.exerciseId}"`
        );
      }
    }
  });

  it('has zero duplicate WOD IDs, titles, format/movement signatures, or repeated moves inside a WOD', () => {
    const ids = new Set<string>();
    const enTitles = new Set<string>();
    const faTitles = new Set<string>();
    const signatures = new Set<string>();

    for (const wod of SEED_WODS) {
      assert.equal(ids.has(wod.id), false, `Duplicate WOD id "${wod.id}"`);
      ids.add(wod.id);

      const enKey = wod.title.en.trim().toLowerCase();
      assert.equal(enTitles.has(enKey), false, `Duplicate WOD EN title "${wod.title.en}"`);
      enTitles.add(enKey);

      const faKey = wod.title.fa.trim();
      assert.equal(faTitles.has(faKey), false, `Duplicate WOD FA title "${wod.title.fa}"`);
      faTitles.add(faKey);

      const moveIds = wod.blocks.map((b) => b.exerciseId);
      assert.equal(
        new Set(moveIds).size,
        moveIds.length,
        `Repeated movement inside WOD "${wod.id}"`
      );

      const sig = `${wod.format}:${[...moveIds].sort().join(',')}`;
      assert.equal(signatures.has(sig), false, `Duplicate WOD format+movements signature "${sig}"`);
      signatures.add(sig);
    }
  });

  it('covers all 3 curated library categories (crossfit_verified, community, fun)', () => {
    assert.ok(SEED_WODS.filter((w) => w.category === 'crossfit_verified').length >= 5);
    assert.ok(SEED_WODS.filter((w) => w.category === 'community').length >= 4);
    assert.ok(SEED_WODS.filter((w) => w.category === 'fun').length >= 4);
  });

  it('maps every seed WOD cleanly to a valid Phase 2 TimerConfig', () => {
    for (const wod of SEED_WODS) {
      const cfg = wodToTimerConfig(wod);
      assert.ok(
        ['stopwatch', 'countdown', 'for-time', 'amrap', 'emom', 'tabata', 'custom'].includes(
          cfg.mode
        )
      );
    }
  });

  it('filters equipment_matched WODs accurately against user inventory', () => {
    const bwMatches = queryWods(SEED_WODS, {
      categoryTab: 'equipment_matched',
      ownedEquipmentIds: [],
    });
    assert.ok(bwMatches.length >= 4);
    assert.ok(bwMatches.every((w) => w.equipmentNeeded.length === 0));

    const kbOnlySet = new Set(['kettlebell']);
    const kbHelen = SEED_WODS.find((w) => w.id === 'wod-cf-kb-helen')!;
    assert.equal(isWodCompatible(kbHelen, kbOnlySet), false); // needs pull-up-bar too
    assert.equal(isWodCompatible(kbHelen, new Set(['kettlebell', 'pull-up-bar'])), true);
  });
});

describe('Quick Workout Generator', () => {
  const durations: QuickDuration[] = [5, 10, 15, 20, 30, 45];
  const difficulties: Array<'beginner' | 'intermediate' | 'advanced'> = [
    'beginner',
    'intermediate',
    'advanced',
  ];
  const focuses: QuickFocus[] = ['full-body', 'upper', 'lower', 'core', 'conditioning'];

  it('generates balanced, equipment-safe workouts for every duration/difficulty/focus in <50ms', () => {
    const minimalGear = ['kettlebell', 'jump-rope'] as const;
    const ownedSet = new Set<string>(minimalGear);

    for (const durationMinutes of durations) {
      for (const difficulty of difficulties) {
        for (const focus of focuses) {
          const start = performance.now();
          const wod = generateQuickWorkout(SEED_EXERCISES, {
            durationMinutes,
            difficulty,
            focus,
            equipmentIds: minimalGear,
            seed: 42,
          });
          const elapsed = performance.now() - start;

          assert.ok(elapsed < 50, `Generation took ${elapsed}ms (>50ms)`);
          assert.ok(wod.blocks.length >= 2);
          for (const block of wod.blocks) {
            const ex = EXERCISE_BY_ID.get(block.exerciseId)!;
            assert.ok(
              isExerciseAvailable(ex, ownedSet),
              `Generated exercise ${ex.id} requires unavailable equipment`
            );
          }
          // Verify valid timer conversion
          const timerCfg = wodToTimerConfig(wod);
          assert.ok(timerCfg.mode);
        }
      }
    }
  });

  it('never assigns 3+ consecutive redundant push/shoulder movements in full-body mode', () => {
    const allGear = CORE_EQUIPMENT.map((e) => e.id);
    for (let seed = 1; seed <= 20; seed += 1) {
      const wod = generateQuickWorkout(SEED_EXERCISES, {
        durationMinutes: 30,
        difficulty: 'intermediate',
        focus: 'full-body',
        equipmentIds: allGear,
        seed,
      });
      const patterns = wod.blocks.map((b) =>
        classifyMovementPattern(EXERCISE_BY_ID.get(b.exerciseId)!)
      );
      let streak = 1;
      for (let i = 1; i < patterns.length; i += 1) {
        if (patterns[i] === 'push' && patterns[i - 1] === 'push') {
          streak += 1;
        } else {
          streak = 1;
        }
        assert.ok(streak < 3, `Too many consecutive push moves in seed ${seed}: ${patterns.join(',')}`);
      }
    }
  });

  it('varies output across different seeds when regenerating', () => {
    const first = generateQuickWorkout(SEED_EXERCISES, {
      durationMinutes: 20,
      difficulty: 'intermediate',
      focus: 'full-body',
      equipmentIds: ['dumbbell', 'kettlebell', 'jump-rope'],
      seed: 100,
    });
    const second = generateQuickWorkout(SEED_EXERCISES, {
      durationMinutes: 20,
      difficulty: 'intermediate',
      focus: 'full-body',
      equipmentIds: ['dumbbell', 'kettlebell', 'jump-rope'],
      seed: 999,
    });
    const sig1 = first.blocks.map((b) => b.exerciseId).join('|');
    const sig2 = second.blocks.map((b) => b.exerciseId).join('|');
    assert.notEqual(sig1, sig2);
  });
});
