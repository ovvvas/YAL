import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DeckOfPainEngine,
  StepChallengeEngine,
  buildDeck,
  buildDualLadderRounds,
  buildDualLadderSteps,
  buildFiveHundredSteps,
  buildHaftKhanSteps,
  buildJuarezValleySteps,
  buildLadderSteps,
  buildMikeTysonStations,
  buildMikeTysonSteps,
  buildPersianPushUpSteps,
  buildWaveAfterWaveSteps,
  computeTenCardSplits,
  getRepsForRank,
  getSecondsForRank,
  shuffleFisherYates,
} from './index';
import type { DeckOfPainConfig } from '../types';

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createManualClock(startMs = 0) {
  let now = startMs;
  return {
    now: () => now,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

const BASE_DECK_CONFIG: DeckOfPainConfig = {
  suitExercises: {
    diamonds: 'bw-air-squat',
    spades: 'bw-push-up',
    hearts: 'bw-sit-up',
    clubs: 'bw-burpee',
  },
  includeJokers: false,
  jokerExerciseId: 'bw-broad-jump',
  jokerReps: 30,
};

describe('DeckOfPainEngine', () => {
  it('maps ranks and jokers to exact rep counts', () => {
    assert.equal(getRepsForRank('2'), 2);
    assert.equal(getRepsForRank('7'), 7);
    assert.equal(getRepsForRank('10'), 10);
    assert.equal(getRepsForRank('J'), 11);
    assert.equal(getRepsForRank('Q'), 11);
    assert.equal(getRepsForRank('K'), 11);
    assert.equal(getRepsForRank('A'), 12);
    assert.equal(getRepsForRank('JOKER', 20), 20);
    assert.equal(getRepsForRank('JOKER', 50), 50);

    // Beginner: A=11, J/Q/K=10 (95 per suit -> 380 total)
    assert.equal(getRepsForRank('A', 30, 'beginner'), 11);
    assert.equal(getRepsForRank('K', 30, 'beginner'), 10);
    assert.equal(getRepsForRank('Q', 30, 'beginner'), 10);
    assert.equal(getRepsForRank('J', 30, 'beginner'), 10);
    assert.equal(getRepsForRank('7', 30, 'beginner'), 7);
    assert.equal(
      buildDeck({ ...BASE_DECK_CONFIG, difficulty: 'beginner' }, createSeededRng(1)).reduce(
        (sum, c) => sum + c.reps,
        0
      ),
      95 * 4
    );

    // Standard: A=12, J/Q/K=11 (99 per suit -> 396 total)
    assert.equal(getRepsForRank('A', 30, 'standard'), 12);
    assert.equal(getRepsForRank('K', 30, 'standard'), 11);
    assert.equal(getRepsForRank('Q', 30, 'standard'), 11);
    assert.equal(getRepsForRank('J', 30, 'standard'), 11);

    // Advanced: A=15, J=11, Q=12, K=13 (105 per suit -> 420 total)
    assert.equal(getRepsForRank('A', 30, 'advanced'), 15);
    assert.equal(getRepsForRank('J', 30, 'advanced'), 11);
    assert.equal(getRepsForRank('Q', 30, 'advanced'), 12);
    assert.equal(getRepsForRank('K', 30, 'advanced'), 13);
    assert.equal(getRepsForRank('9', 30, 'advanced'), 9);
    assert.equal(
      buildDeck({ ...BASE_DECK_CONFIG, difficulty: 'advanced' }, createSeededRng(2)).reduce(
        (sum, c) => sum + c.reps,
        0
      ),
      105 * 4
    );

    // Pahlavan: A=20, J=12, Q=14, K=16 (116 per suit -> 464 total)
    assert.equal(getRepsForRank('A', 30, 'pahlavan'), 20);
    assert.equal(getRepsForRank('J', 30, 'pahlavan'), 12);
    assert.equal(getRepsForRank('Q', 30, 'pahlavan'), 14);
    assert.equal(getRepsForRank('K', 30, 'pahlavan'), 16);
    assert.equal(getRepsForRank('5', 30, 'pahlavan'), 5);
    assert.equal(
      buildDeck({ ...BASE_DECK_CONFIG, difficulty: 'pahlavan' }, createSeededRng(3)).reduce(
        (sum, c) => sum + c.reps,
        0
      ),
      116 * 4
    );
    assert.equal(getSecondsForRank('A', 45, 'pahlavan'), 100);
  });

  it('builds 52-card and 54-card decks with zero duplicates', () => {
    const deck52 = buildDeck(BASE_DECK_CONFIG, createSeededRng(42));
    assert.equal(deck52.length, 52);
    assert.equal(new Set(deck52.map((c) => c.id)).size, 52);

    const deck54 = buildDeck(
      { ...BASE_DECK_CONFIG, includeJokers: true, jokerReps: 40 },
      createSeededRng(99)
    );
    assert.equal(deck54.length, 54);
    assert.equal(new Set(deck54.map((c) => c.id)).size, 54);
    const jokers = deck54.filter((c) => c.suit === 'joker');
    assert.equal(jokers.length, 2);
    assert.ok(jokers.every((j) => j.reps === 40 && j.exerciseId === 'bw-broad-jump'));

    // Total reps per standard suit: (2+3+4+5+6+7+8+9+10) + 11*3 + 12 = 54 + 33 + 12 = 99
    assert.equal(
      deck52.reduce((sum, c) => sum + c.reps, 0),
      99 * 4
    );

    // Independent per-Joker customization (reps + isometric hold seconds)
    const customJokerDeck = buildDeck(
      {
        ...BASE_DECK_CONFIG,
        includeJokers: true,
        jokers: [
          { exerciseId: 'bw-burpee', value: 25, unit: 'reps' },
          { exerciseId: 'bw-plank', value: 60, unit: 'seconds' },
        ],
      },
      createSeededRng(17)
    );
    assert.equal(customJokerDeck.length, 54);
    const j1 = customJokerDeck.find((c) => c.id === 'joker-1');
    const j2 = customJokerDeck.find((c) => c.id === 'joker-2');
    assert.equal(j1?.exerciseId, 'bw-burpee');
    assert.equal(j1?.reps, 25);
    assert.equal(j1?.unit, 'reps');
    assert.equal(j1?.jokerIndex, 1);
    assert.equal(j2?.exerciseId, 'bw-plank');
    assert.equal(j2?.reps, 60);
    assert.equal(j2?.unit, 'seconds');
    assert.equal(j2?.jokerIndex, 2);

    // Summary tracks reps and hold seconds separately
    const customEngine = new DeckOfPainEngine(
      {
        ...BASE_DECK_CONFIG,
        includeJokers: true,
        jokers: [
          { exerciseId: 'bw-burpee', value: 25, unit: 'reps' },
          { exerciseId: 'bw-plank', value: 60, unit: 'seconds' },
        ],
      },
      { rng: createSeededRng(23) }
    );
    customEngine.start();
    for (let i = 0; i < 54; i += 1) customEngine.advance();
    const customSummary = customEngine.getSummary();
    assert.equal(customSummary.totalReps, 99 * 4 + 25);
    assert.equal(customSummary.totalHoldSeconds, 60);
    assert.equal(customSummary.holdSecondsByExercise['bw-plank'], 60);

    // Isometric suit measured in seconds (rank × 5s)
    assert.equal(getSecondsForRank('2'), 10);
    assert.equal(getSecondsForRank('A'), 60);
    const isoSuitDeck = buildDeck(
      {
        ...BASE_DECK_CONFIG,
        suitExercises: { ...BASE_DECK_CONFIG.suitExercises, clubs: 'bw-wall-sit' },
        suitUnits: { clubs: 'seconds' },
      },
      createSeededRng(31)
    );
    const clubCards = isoSuitDeck.filter((c) => c.suit === 'clubs');
    assert.equal(clubCards.length, 13);
    assert.ok(clubCards.every((c) => c.unit === 'seconds'));
    assert.equal(
      clubCards.reduce((sum, c) => sum + c.reps, 0),
      99 * 5
    );
  });

  it('shuffles deterministically with Fisher-Yates without losing elements', () => {
    const source = Array.from({ length: 54 }, (_, i) => i);
    const a = shuffleFisherYates(source, createSeededRng(7));
    const b = shuffleFisherYates(source, createSeededRng(7));
    assert.deepEqual(a, b);
    assert.notDeepEqual(a, source);
    assert.equal(new Set(a).size, 54);
  });

  it('tracks exact per-card timing across pause/resume and builds 10-card splits', () => {
    const clock = createManualClock(1000);
    const engine = new DeckOfPainEngine(BASE_DECK_CONFIG, {
      clock: clock.now,
      rng: createSeededRng(123),
    });

    engine.start();
    assert.equal(engine.state, 'RUNNING');
    assert.equal(engine.getDeck().length, 52);

    // Card 0: 2500ms running + 10000ms paused + 1500ms running = 4000ms
    clock.advance(2500);
    engine.pause();
    assert.equal(engine.state, 'PAUSED');
    clock.advance(10000);
    engine.resume();
    assert.equal(engine.state, 'RUNNING');
    clock.advance(1500);
    engine.advance();

    assert.equal(engine.getRecords()[0].durationMs, 4000);
    assert.equal(engine.getCurrentIndex(), 1);

    // Complete remaining 51 cards at 1000ms each
    for (let i = 1; i < 52; i += 1) {
      clock.advance(1000);
      engine.advance();
    }

    assert.equal(engine.state, 'COMPLETED');
    assert.equal(engine.getCurrentStep(), null);

    const summary = engine.getSummary();
    assert.equal(summary.completedUnits, 52);
    assert.equal(summary.totalUnits, 52);
    assert.equal(summary.totalReps, 396);
    assert.equal(summary.totalElapsedMs, 55000);
    assert.equal(summary.repsByExercise['bw-air-squat'], 99);
    assert.equal(summary.repsByExercise['bw-push-up'], 99);
    assert.equal(summary.repsByExercise['bw-sit-up'], 99);
    assert.equal(summary.repsByExercise['bw-burpee'], 99);

    assert.equal(summary.tenCardSplits.length, 6);
    assert.equal(summary.tenCardSplits[0].label, '1-10');
    assert.equal(summary.tenCardSplits[0].totalDurationMs, 13000); // 4000 + 9*1000
    assert.equal(summary.tenCardSplits[5].label, '51-52');
    assert.equal(summary.tenCardSplits[5].cardCount, 2);
    assert.equal(
      summary.tenCardSplits.reduce((s, x) => s + x.totalReps, 0),
      summary.totalReps
    );

    const manualSplits = computeTenCardSplits(summary.records);
    assert.deepEqual(manualSplits, summary.tenCardSplits);
  });
});

describe('Progression Challenge Builders & StepChallengeEngine', () => {
  it('builds Juarez Valley alternating ladders accurately for Standard and Professional modes', () => {
    const p10 = buildJuarezValleySteps(10, 'bw-burpee', 'bw-high-knees');
    assert.deepEqual(
      p10.map((s) => s.reps),
      [10, 1, 9, 2, 8, 3, 7, 4, 6, 5]
    );
    assert.equal(
      p10.reduce((sum, s) => sum + s.reps, 0),
      55
    );
    assert.ok(p10.every((s) => s.transitionText === 'bw-high-knees'));

    // Exact N=20 Professional Extended Valley walkthrough check
    const p20Pro = buildJuarezValleySteps(20, 'bw-push-up', undefined, 'professional');
    assert.equal(p20Pro.length, 40);
    assert.equal(
      p20Pro.reduce((sum, s) => sum + s.reps, 0),
      420
    );
    assert.equal(p20Pro[0].reps, 20);
    assert.equal(p20Pro[1].reps, 1);
    assert.equal(p20Pro[18].reps, 11);
    assert.equal(p20Pro[19].reps, 10);
    assert.equal(p20Pro[20].reps, 10);
    assert.equal(p20Pro[21].reps, 11);
    assert.equal(p20Pro[38].reps, 1);
    assert.equal(p20Pro[39].reps, 20);

    // Exact matrix verification for N = 5, 10, 15, 20, 25, 30
    const expectedMatrix: Array<[number, number, number, number, number]> = [
      [5, 5, 15, 10, 30],
      [10, 10, 55, 20, 110],
      [15, 15, 120, 30, 240],
      [20, 20, 210, 40, 420],
      [25, 25, 325, 50, 650],
      [30, 30, 465, 60, 930],
    ];
    for (const [n, stdSets, stdReps, proSets, proReps] of expectedMatrix) {
      const std = buildJuarezValleySteps(n, 'bw-air-squat', undefined, 'standard');
      assert.equal(std.length, stdSets);
      assert.equal(
        std.reduce((sum, s) => sum + s.reps, 0),
        stdReps
      );
      const pro = buildJuarezValleySteps(n, 'bw-air-squat', undefined, 'professional');
      assert.equal(pro.length, proSets);
      assert.equal(
        pro.reduce((sum, s) => sum + s.reps, 0),
        proReps
      );
    }
  });

  it('builds Ladder up, down, and pyramid without duplicating the peak', () => {
    const up = buildLadderSteps('up', 2, 10, 2, ['bw-push-up']);
    assert.deepEqual(
      up.map((s) => s.reps),
      [2, 4, 6, 8, 10]
    );

    const down = buildLadderSteps('down', 1, 7, 3, ['bw-air-squat']);
    assert.deepEqual(
      down.map((s) => s.reps),
      [7, 4, 1]
    );

    const pyramid = buildLadderSteps('pyramid', 1, 5, 2, ['bw-burpee', 'bw-sit-up']);
    assert.deepEqual(
      pyramid.map((s) => s.reps),
      [1, 3, 5, 3, 1]
    );
    assert.equal(pyramid[0].exerciseIds.length, 2);

    // 1..10 single peak (19 steps, 100 reps) vs repeat peak (20 steps, 110 reps)
    const p10Single = buildLadderSteps('pyramid', 1, 10, 1, ['bw-push-up'], false);
    assert.equal(p10Single.length, 19);
    assert.equal(
      p10Single.reduce((s, x) => s + x.reps, 0),
      100
    );
    const p10Double = buildLadderSteps('pyramid', 1, 10, 1, ['bw-push-up'], true);
    assert.equal(p10Double.length, 20);
    assert.equal(
      p10Double.reduce((s, x) => s + x.reps, 0),
      110
    );
    assert.equal(p10Double[9].reps, 10);
    assert.equal(p10Double[10].reps, 10);
  });

  it('builds Dual Ladder Up & Down alternating rounds with exact opposing volumes', () => {
    const rounds10 = buildDualLadderRounds(10);
    assert.equal(rounds10.length, 10);
    assert.equal(rounds10[0].descReps, 10);
    assert.equal(rounds10[0].ascReps, 1);
    assert.equal(rounds10[9].descReps, 1);
    assert.equal(rounds10[9].ascReps, 10);
    assert.equal(
      rounds10.reduce((s, r) => s + r.descReps, 0),
      55
    );
    assert.equal(
      rounds10.reduce((s, r) => s + r.ascReps, 0),
      55
    );

    const steps10 = buildDualLadderSteps(10, 'bw-push-up', 'pb-strict-pull-up');
    assert.equal(steps10.length, 20);
    assert.deepEqual(
      steps10.slice(0, 6).map((s) => ({ ex: s.exerciseIds[0], reps: s.reps })),
      [
        { ex: 'bw-push-up', reps: 10 },
        { ex: 'pb-strict-pull-up', reps: 1 },
        { ex: 'bw-push-up', reps: 9 },
        { ex: 'pb-strict-pull-up', reps: 2 },
        { ex: 'bw-push-up', reps: 8 },
        { ex: 'pb-strict-pull-up', reps: 3 },
      ]
    );
    assert.equal(
      steps10.reduce((s, x) => s + x.reps, 0),
      110
    );

    // Engine groups each descending+ascending pair into a single round split of 11 reps
    const engine = new StepChallengeEngine('ladder', steps10);
    engine.start();
    for (let i = 0; i < steps10.length; i += 1) engine.advance();
    const summary = engine.getSummary();
    assert.equal(summary.totalReps, 110);
    assert.equal(summary.groupSplits.length, 10);
    assert.ok(summary.groupSplits.every((g) => g.reps === 11));

    // Check alternate base sizes (5 -> 15+15=30, 12 -> 78+78=156)
    const steps5 = buildDualLadderSteps(5, 'bw-push-up', 'pb-strict-pull-up');
    assert.equal(steps5.length, 10);
    assert.equal(steps5.reduce((s, x) => s + x.reps, 0), 30);

    const steps12 = buildDualLadderSteps(12, 'bw-push-up', 'pb-strict-pull-up');
    assert.equal(steps12.length, 24);
    assert.equal(steps12.reduce((s, x) => s + x.reps, 0), 156);
  });

  it('builds Mike Tyson Squats tiers and 10-station method (1,3,5,...,19 = 100)', () => {
    const stations10 = buildMikeTysonStations(10);
    assert.equal(stations10.length, 10);
    assert.deepEqual(
      stations10.map((s) => s.reps),
      [1, 3, 5, 7, 9, 11, 13, 15, 17, 19]
    );
    assert.equal(stations10[0].formula, '1');
    assert.equal(stations10[1].formula, '1 + 2 = 3');
    assert.equal(stations10[9].formula, '9 + 10 = 19');
    assert.equal(
      stations10.reduce((s, x) => s + x.reps, 0),
      100
    );

    const stationSteps = buildMikeTysonSteps('stations', 30, 'bw-air-squat');
    assert.equal(stationSteps.length, 10);
    assert.equal(stationSteps.reduce((s, x) => s + x.reps, 0), 100);
    assert.equal(stationSteps[0].secondaryTimerSec, 30);
    assert.equal(stationSteps[9].secondaryTimerSec, undefined);

    const stationNoRest = buildMikeTysonSteps('stations', 0, 'bw-air-squat');
    assert.ok(stationNoRest.every((s) => s.secondaryLabel === undefined));

    const starter = buildMikeTysonSteps('starter', 45);
    assert.equal(starter.length, 10);
    assert.equal(
      starter.reduce((s, x) => s + x.reps, 0),
      100
    );
    assert.equal(starter[0].secondaryTimerSec, 45);
    assert.equal(starter[9].secondaryTimerSec, undefined);

    const standard = buildMikeTysonSteps('standard', 60);
    assert.equal(standard.length, 10);
    assert.equal(
      standard.reduce((s, x) => s + x.reps, 0),
      250
    );

    const legend = buildMikeTysonSteps('legend', 90);
    assert.equal(legend.length, 16);
    assert.equal(
      legend.reduce((s, x) => s + x.reps, 0),
      400
    );
    assert.equal(legend[15].secondaryTimerSec, undefined);
  });

  it('builds exact Wave After Wave 12-set matrix', () => {
    const steps = buildWaveAfterWaveSteps(['bw-push-up']);
    assert.equal(steps.length, 12);
    assert.deepEqual(
      steps.map((s) => s.reps),
      [10, 20, 30, 30, 20, 10, 10, 20, 30, 15, 10, 5]
    );
    assert.equal(
      steps.reduce((s, x) => s + x.reps, 0),
      210
    );
    assert.equal(new Set(steps.map((s) => s.groupIndex)).size, 4);
  });

  it('builds exact Five Hundred 5-stage 500-rep matrix', () => {
    const steps = buildFiveHundredSteps('bw-air-squat');
    assert.equal(steps.length, 22); // 10 + 5 + 4 + 2 + 1
    assert.equal(
      steps.reduce((s, x) => s + x.reps, 0),
      500
    );
    for (let g = 0; g < 5; g += 1) {
      assert.equal(
        steps.filter((s) => s.groupIndex === g).reduce((sum, s) => sum + s.reps, 0),
        100
      );
    }
  });

  it('builds exact Persian Push-up 11 paired rounds', () => {
    const steps = buildPersianPushUpSteps();
    assert.equal(steps.length, 11);
    assert.equal(steps[0].reps, 11);
    assert.equal(steps[0].secondaryTimerSec, 10);
    assert.equal(steps[10].reps, 1);
    assert.equal(steps[10].secondaryTimerSec, 60);
    assert.equal(
      steps.reduce((s, x) => s + x.reps, 0),
      66
    );
    assert.equal(
      steps.reduce((s, x) => s + (x.secondaryTimerSec ?? 0), 0),
      385
    );
    assert.ok(steps.every((s) => s.secondaryLabel === 'plank'));
  });

  it('builds exact Haft Khan 7×7 pyramid totaling 1,029 reps', () => {
    const seven = [
      'bw-air-squat',
      'bw-push-up',
      'bw-sit-up',
      'bw-reverse-lunge',
      'bw-mountain-climber',
      'bw-glute-bridge',
      'bw-jumping-jack',
    ];
    const steps = buildHaftKhanSteps(seven);
    assert.equal(steps.length, 49);
    assert.equal(
      steps.reduce((s, x) => s + x.reps, 0),
      1029
    );
    for (let t = 0; t < 7; t += 1) {
      assert.equal(
        steps.filter((s) => s.groupIndex === t).reduce((sum, s) => sum + s.reps, 0),
        147
      );
    }
  });

  it('runs StepChallengeEngine lifecycle with group splits and pause/resume', () => {
    const clock = createManualClock(0);
    const steps = buildWaveAfterWaveSteps(['bw-push-up', 'bw-air-squat']);
    const engine = new StepChallengeEngine('wave-after-wave', steps, { clock: clock.now });

    assert.equal(engine.state, 'IDLE');
    engine.start();
    assert.equal(engine.state, 'RUNNING');

    // Wave 1 (3 sets): 2000ms + pause 5000ms + 3000ms + 5000ms = 10000ms
    clock.advance(2000);
    engine.pause();
    clock.advance(5000);
    engine.resume();
    engine.advance();
    clock.advance(3000);
    engine.advance();
    clock.advance(5000);
    engine.advance();

    const mid = engine.getSummary();
    assert.equal(mid.completedUnits, 3);
    assert.equal(mid.groupSplits.length, 1);
    assert.equal(mid.groupSplits[0].durationMs, 10000);
    assert.equal(mid.groupSplits[0].reps, 120); // (10+20+30) * 2 exercises

    const finished = engine.finish();
    assert.equal(engine.state, 'COMPLETED');
    assert.equal(finished.totalReps, 120);

    engine.reset();
    assert.equal(engine.state, 'IDLE');
    assert.equal(engine.getSummary().completedUnits, 0);
  });
});
