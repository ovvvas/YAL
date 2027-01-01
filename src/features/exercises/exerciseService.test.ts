import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CORE_EQUIPMENT } from '../equipment/catalog';
import {
  getExerciseCountingUnit,
  isDynamicExercise,
  isExerciseAvailable,
  isIsometricExercise,
  normalizeSearchText,
  queryExercisesFromList,
} from './exerciseService';
import { SEED_EXERCISES } from './seedExercises';
import type { Exercise } from './types';

describe('Equipment & Exercise Library Integrity', () => {
  it('defines all 12 core equipment items with bilingual names', () => {
    assert.equal(CORE_EQUIPMENT.length, 12);
    for (const eq of CORE_EQUIPMENT) {
      assert.ok(eq.id.length > 0);
      assert.ok(eq.name.en.trim().length > 0);
      assert.ok(eq.name.fa.trim().length > 0);
    }
  });

  it('maps every core equipment item to at least 2 exercises in the seed catalog', () => {
    for (const eq of CORE_EQUIPMENT) {
      const mapped = SEED_EXERCISES.filter((ex) => ex.equipmentRequired.includes(eq.id));
      assert.ok(
        mapped.length >= 2,
        `Expected at least 2 exercises for ${eq.id}, found ${mapped.length}`
      );
    }
  });

  it('includes a rich set of bodyweight movements with empty equipmentRequired', () => {
    const bw = SEED_EXERCISES.filter((ex) => ex.equipmentRequired.length === 0);
    assert.ok(bw.length >= 15, `Expected >=15 bodyweight exercises, found ${bw.length}`);
  });

  it('keeps exercise IDs, English names, and Persian names unique across the seed catalog', () => {
    const ids = new Set(SEED_EXERCISES.map((e) => e.id));
    assert.equal(ids.size, SEED_EXERCISES.length, 'Duplicate exercise ID detected');

    const enNames = new Set(SEED_EXERCISES.map((e) => normalizeSearchText(e.name.en)));
    assert.equal(enNames.size, SEED_EXERCISES.length, 'Duplicate English exercise name detected');

    const faNames = new Set(SEED_EXERCISES.map((e) => normalizeSearchText(e.name.fa)));
    assert.equal(faNames.size, SEED_EXERCISES.length, 'Duplicate Persian exercise name detected');
  });
});

describe('Bilingual Search & Filtering', () => {
  it('normalizes Persian Arabic-variant characters and half-spaces', () => {
    assert.equal(normalizeSearchText('كتل‌بل'), normalizeSearchText('کتل بل'));
    assert.equal(normalizeSearchText('دابل‌آندر'), normalizeSearchText('دابل آندر'));
  });

  it('searches instantaneously across both English and Persian names', () => {
    const enMatch = queryExercisesFromList(SEED_EXERCISES, { search: 'thruster' });
    assert.ok(enMatch.some((ex) => ex.id === 'db-thruster'));

    const faMatch = queryExercisesFromList(SEED_EXERCISES, { search: 'تراستر' });
    assert.ok(faMatch.some((ex) => ex.id === 'db-thruster'));

    const faNormalized = queryExercisesFromList(SEED_EXERCISES, { search: 'كتل بل' });
    assert.ok(faNormalized.some((ex) => ex.id === 'kb-swing'));
  });

  it('filters accurately by availableOnly based on owned equipment inventory', () => {
    const noneOwned: string[] = [];
    const bwOnly = queryExercisesFromList(SEED_EXERCISES, {
      availableOnly: true,
      ownedEquipmentIds: [],
    });
    assert.ok(bwOnly.every((ex) => ex.equipmentRequired.length === 0));
    assert.equal(bwOnly.length, SEED_EXERCISES.filter((e) => e.equipmentRequired.length === 0).length);

    // Multi-equipment exercise (e.g. banded assisted pull-up requires BOTH long-band and pull-up-bar)
    const assistedPullUp = SEED_EXERCISES.find((e) => e.id === 'lb-assisted-pull-up')!;
    assert.equal(isExerciseAvailable(assistedPullUp, new Set(['pull-up-bar'])), false);
    assert.equal(isExerciseAvailable(assistedPullUp, new Set(['long-band'])), false);
    assert.equal(
      isExerciseAvailable(assistedPullUp, new Set(['long-band', 'pull-up-bar'])),
      true
    );
    assert.equal(noneOwned.length, 0);
  });

  it('composes category, difficulty, muscle, and custom filters seamlessly', () => {
    const custom: Exercise = {
      id: 'custom-test-1',
      name: { en: 'Sled Push', fa: 'هل دادن سورتمه' },
      description: { en: 'Drive sled hard.', fa: 'سورتمه را با قدرت هل دهید.' },
      category: 'conditioning' as unknown as Exercise['category'],
      difficulty: 'advanced',
      primaryMuscles: ['quads', 'glutes'],
      secondaryMuscles: ['core'],
      equipmentRequired: [],
      trackingType: 'distance',
      isCustom: true,
    };
    const combined = [custom, ...SEED_EXERCISES];

    const customMatches = queryExercisesFromList(combined, { customOnly: true });
    assert.equal(customMatches.length, 1);
    assert.equal(customMatches[0].id, 'custom-test-1');

    const coreIntermediate = queryExercisesFromList(SEED_EXERCISES, {
      category: 'core',
      difficulty: 'intermediate',
    });
    assert.ok(coreIntermediate.length >= 2);
    assert.ok(
      coreIntermediate.every((ex) => ex.category === 'core' && ex.difficulty === 'intermediate')
    );

    const glutesWithKb = queryExercisesFromList(SEED_EXERCISES, {
      muscles: ['glutes'],
      equipmentIds: ['kettlebell'],
    });
    assert.ok(glutesWithKb.some((ex) => ex.id === 'kb-swing'));
    assert.ok(glutesWithKb.every((ex) => ex.equipmentRequired.includes('kettlebell')));
  });

  it('classifies isometric holds as seconds and dynamic movements as reps', () => {
    const byId = new Map(SEED_EXERCISES.map((ex) => [ex.id, ex]));

    const isometricIds = [
      'bw-plank',
      'bw-high-plank',
      'bw-side-plank',
      'bw-reverse-plank',
      'bw-long-lever-plank',
      'bw-wall-sit',
      'bw-wall-push',
      'bw-hollow-hold',
      'bw-superman-hold',
      'bw-handstand-hold',
      'pb-dead-hang',
      'par-l-sit',
    ];
    for (const id of isometricIds) {
      const ex = byId.get(id);
      assert.ok(ex, `Missing isometric exercise ${id}`);
      assert.equal(isIsometricExercise(ex), true, `${id} must be isometric`);
      assert.equal(isDynamicExercise(ex), false, `${id} must not be dynamic`);
      assert.equal(getExerciseCountingUnit(ex), 'seconds', `${id} must use seconds`);
    }

    const dynamicIds = [
      'bw-push-up',
      'bw-sit-up',
      'bw-jumping-jack',
      'bw-air-squat',
      'bw-burpee',
      'bw-high-knees',
      'bw-butt-kicks',
      'bw-plank-jacks',
      'bw-up-down-plank',
      'bw-spiderman-plank',
      'bw-plank-shoulder-tap',
    ];
    for (const id of dynamicIds) {
      const ex = byId.get(id);
      assert.ok(ex, `Missing dynamic exercise ${id}`);
      assert.equal(isDynamicExercise(ex), true, `${id} must be dynamic`);
      assert.equal(isIsometricExercise(ex), false, `${id} must not be isometric`);
      assert.equal(getExerciseCountingUnit(ex), 'reps', `${id} must use reps`);
    }
  });
});
