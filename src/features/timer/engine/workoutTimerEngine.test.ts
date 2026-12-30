import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildTimeline, estimateTotalDurationSec } from './timeline';
import { WorkoutTimerEngine } from './workoutTimerEngine';
import type { TimerCueEvent, TimerSessionResult } from './types';

function createFakeClock(startMs = 1000) {
  let now = startMs;
  let wallSec = 0;
  return {
    clock: () => now,
    wallClock: () => new Date(Date.UTC(2026, 11, 29, 12, 0, wallSec++)).toISOString(),
    advance(ms: number) {
      now += ms;
    },
  };
}

describe('WorkoutTimerEngine — State Machine & Drift-Free Clock', () => {
  it('handles lead-in countdown, pause/resume sub-second precision, and completion', () => {
    const fake = createFakeClock(0);
    const cues: TimerCueEvent[] = [];
    let completed: TimerSessionResult | null = null;

    const engine = new WorkoutTimerEngine(
      { mode: 'countdown', durationSec: 10 },
      {
        leadInSec: 3,
        clock: fake.clock,
        wallClock: fake.wallClock,
        onCue: (c) => cues.push(c),
        onComplete: (r) => {
          completed = r;
        },
      }
    );

    const s0 = engine.getSnapshot();
    assert.equal(s0.state, 'IDLE');
    assert.equal(s0.displayMs, 10000);

    engine.start();
    assert.equal(engine.getSnapshot().state, 'COUNTDOWN');
    assert.equal(engine.getSnapshot().leadInRemainingMs, 3000);

    // Pause halfway through countdown
    fake.advance(1450);
    const pLead = engine.pause();
    assert.equal(pLead.state, 'PAUSED');
    assert.equal(pLead.pausedFrom, 'COUNTDOWN');
    assert.equal(pLead.leadInRemainingMs, 1550);

    // Idle time while paused must not advance countdown
    fake.advance(5000);
    assert.equal(engine.getSnapshot().leadInRemainingMs, 1550);

    engine.resume();
    fake.advance(1550);
    const afterLead = engine.sync();
    assert.equal(afterLead.state, 'RUNNING');
    assert.equal(afterLead.elapsedMs, 0);

    // Sub-second pause/resume during RUNNING
    fake.advance(4325);
    const pRun = engine.pause();
    assert.equal(pRun.state, 'PAUSED');
    assert.equal(pRun.elapsedMs, 4325);

    fake.advance(20000);
    engine.resume();
    fake.advance(5675);
    const done = engine.sync();
    assert.equal(done.state, 'COMPLETED');
    assert.equal(done.elapsedMs, 10000);
    assert.ok(completed !== null);
    assert.equal(done.result?.mode, 'countdown');
    assert.equal(done.result?.totalElapsedMs, 10000);
    assert.ok(cues.includes('countdown-tick'));
    assert.ok(cues.includes('work-start'));
    assert.ok(cues.includes('complete'));
  });

  it('recovers accurately after a long background suspension (>60s jump)', () => {
    const fake = createFakeClock(500);
    const cues: TimerCueEvent[] = [];

    const engine = new WorkoutTimerEngine(
      { mode: 'emom', intervalSec: 60, rounds: 5 },
      {
        leadInSec: 0,
        clock: fake.clock,
        wallClock: fake.wallClock,
        onCue: (c) => cues.push(c),
      }
    );

    engine.start();
    // Simulate app backgrounded for 2m 15.042s
    fake.advance(135042);
    const snap = engine.sync();
    assert.equal(snap.state, 'RUNNING');
    assert.equal(snap.elapsedMs, 135042);
    assert.equal(snap.currentRound, 3);
    assert.equal(snap.currentBlockRemainingMs, 44958);
    // Should fire only one transition cue on wake, never a flood
    const workStarts = cues.filter((c) => c === 'work-start');
    assert.equal(workStarts.length, 2); // initial start + wake transition into round 3
  });

  it('completes cleanly if background jump passes total duration', () => {
    const fake = createFakeClock(0);
    let completed: TimerSessionResult | null = null;

    const engine = new WorkoutTimerEngine(
      { mode: 'amrap', durationSec: 120 },
      {
        leadInSec: 3,
        clock: fake.clock,
        wallClock: fake.wallClock,
        onComplete: (r) => {
          completed = r;
        },
      }
    );

    engine.start();
    fake.advance(180000); // 3 minutes jump covers 3s lead-in + 120s AMRAP
    const snap = engine.sync();
    assert.equal(snap.state, 'COMPLETED');
    assert.equal(snap.elapsedMs, 120000);
    assert.equal(completed!.totalElapsedMs, 120000);
  });
});

describe('WorkoutTimerEngine — All 7 Modes & Split Math', () => {
  it('Stopwatch captures exact laps and deltas', () => {
    const fake = createFakeClock(0);
    const engine = new WorkoutTimerEngine(
      { mode: 'stopwatch' },
      { leadInSec: 0, clock: fake.clock, wallClock: fake.wallClock }
    );

    engine.start();
    fake.advance(12340);
    const l1 = engine.recordSplit('Lap 1');
    fake.advance(8660);
    const l2 = engine.recordSplit('Lap 2');
    fake.advance(4000);
    const resultSnap = engine.finish();

    assert.equal(l1?.timestampMs, 12340);
    assert.equal(l1?.deltaMs, 12340);
    assert.equal(l2?.timestampMs, 21000);
    assert.equal(l2?.deltaMs, 8660);
    assert.equal(resultSnap.state, 'COMPLETED');
    assert.equal(resultSnap.result?.totalElapsedMs, 25000);
    assert.equal(resultSnap.result?.splits.length, 2);
  });

  it('For Time enforces optional time cap and tracks hitTimeCap', () => {
    const fake = createFakeClock(0);
    const engine = new WorkoutTimerEngine(
      { mode: 'for-time', timeCapSec: 60 },
      { leadInSec: 0, clock: fake.clock, wallClock: fake.wallClock }
    );

    engine.start();
    fake.advance(25000);
    engine.recordSplit('Round 1');
    fake.advance(40000); // 65s > 60s cap
    const snap = engine.sync();

    assert.equal(snap.state, 'COMPLETED');
    assert.equal(snap.hitTimeCap, true);
    assert.equal(snap.result?.hitTimeCap, true);
    assert.equal(snap.result?.totalElapsedMs, 60000);
    assert.equal(snap.result?.roundsCompleted, 1);
  });

  it('For Time manual finish before cap reports hitTimeCap: false', () => {
    const fake = createFakeClock(0);
    const engine = new WorkoutTimerEngine(
      { mode: 'for-time', timeCapSec: 300 },
      { leadInSec: 0, clock: fake.clock, wallClock: fake.wallClock }
    );

    engine.start();
    fake.advance(142500);
    const snap = engine.finish();
    assert.equal(snap.state, 'COMPLETED');
    assert.equal(snap.result?.hitTimeCap, false);
    assert.equal(snap.result?.totalElapsedMs, 142500);
  });

  it('AMRAP tracks rounds and round split timestamps', () => {
    const fake = createFakeClock(0);
    const engine = new WorkoutTimerEngine(
      { mode: 'amrap', durationSec: 180 },
      { leadInSec: 0, clock: fake.clock, wallClock: fake.wallClock }
    );

    engine.start();
    fake.advance(40000);
    engine.recordSplit();
    fake.advance(50000);
    engine.recordSplit();
    fake.advance(90000);
    const snap = engine.sync();

    assert.equal(snap.state, 'COMPLETED');
    assert.equal(snap.result?.roundsCompleted, 2);
    assert.equal(snap.result?.splits[0].deltaMs, 40000);
    assert.equal(snap.result?.splits[1].deltaMs, 50000);
    assert.equal(snap.result?.splits[1].timestampMs, 90000);
  });

  it('EMOM emits 3-2-1 warning ticks and transitions each interval', () => {
    const fake = createFakeClock(0);
    const cues: TimerCueEvent[] = [];
    const engine = new WorkoutTimerEngine(
      { mode: 'emom', intervalSec: 60, rounds: 3 },
      { leadInSec: 0, clock: fake.clock, wallClock: fake.wallClock, onCue: (c) => cues.push(c) }
    );

    engine.start();
    fake.advance(57000);
    assert.equal(engine.sync().isWarningLast5s, true);
    fake.advance(1000);
    engine.sync();
    fake.advance(1000);
    engine.sync();
    fake.advance(1000);
    const round2 = engine.sync();

    assert.equal(round2.currentRound, 2);
    assert.equal(cues.filter((c) => c === 'warning-tick').length, 3);
    assert.equal(cues.filter((c) => c === 'work-start').length, 2);
  });

  it('Tabata builds multi-set schedule with rest-between-sets accurately', () => {
    const config = {
      mode: 'tabata' as const,
      workSec: 20,
      restSec: 10,
      rounds: 2,
      sets: 2,
      restBetweenSetsSec: 60,
    };
    const timeline = buildTimeline(config);
    // Set 1: Work(20), Rest(10), Work(20) => 50s
    // Set Rest: 60s => 110s
    // Set 2: Work(20), Rest(10), Work(20) => 160s
    assert.equal(timeline.length, 7);
    assert.equal(estimateTotalDurationSec(config), 160);

    const fake = createFakeClock(0);
    const cues: TimerCueEvent[] = [];
    const engine = new WorkoutTimerEngine(config, {
      leadInSec: 0,
      clock: fake.clock,
      wallClock: fake.wallClock,
      onCue: (c) => cues.push(c),
    });
    engine.start();
    fake.advance(20000);
    const restSnap = engine.sync();
    assert.equal(restSnap.currentPhase, 'rest');
    assert.ok(cues.includes('rest-start'));

    fake.advance(140000);
    const done = engine.sync();
    assert.equal(done.state, 'COMPLETED');
    assert.equal(done.result?.roundsCompleted, 4);
    assert.equal(done.result?.totalElapsedMs, 160000);
  });

  it('Custom interval timer executes arbitrary prep/work/rest blocks', () => {
    const fake = createFakeClock(0);
    const engine = new WorkoutTimerEngine(
      {
        mode: 'custom',
        name: 'Warmup',
        blocks: [
          { id: '1', label: 'Breathing', type: 'prep', durationSec: 10 },
          { id: '2', label: 'Burpees', type: 'work', durationSec: 30 },
          { id: '3', label: 'Recover', type: 'rest', durationSec: 15 },
          { id: '4', label: 'Plank', type: 'work', durationSec: 45 },
        ],
      },
      { leadInSec: 0, clock: fake.clock, wallClock: fake.wallClock }
    );

    engine.start();
    assert.equal(engine.getSnapshot().currentPhase, 'prep');
    assert.equal(engine.getSnapshot().currentBlockLabel, 'Breathing');

    fake.advance(10000);
    assert.equal(engine.sync().currentBlockLabel, 'Burpees');
    assert.equal(engine.getSnapshot().currentPhase, 'work');

    fake.advance(30000);
    assert.equal(engine.sync().currentBlockLabel, 'Recover');
    assert.equal(engine.getSnapshot().currentPhase, 'rest');

    fake.advance(60000);
    const done = engine.sync();
    assert.equal(done.state, 'COMPLETED');
    assert.equal(done.result?.totalElapsedMs, 100000);
    assert.equal(done.result?.roundsCompleted, 2);
  });

  it('Interval mode builds work/rest/sets timeline, respects rest=0, and starts immediately when lead-in is disabled', () => {
    const withRest = {
      mode: 'interval' as const,
      workSec: 40,
      restSec: 20,
      sets: 3,
    };
    const tl = buildTimeline(withRest);
    // Work(40), Rest(20), Work(40), Rest(20), Work(40) => 160s (no rest after final set)
    assert.equal(tl.length, 5);
    assert.equal(estimateTotalDurationSec(withRest), 160);
    assert.equal(tl[0].set, 1);
    assert.equal(tl[0].totalSets, 3);
    assert.equal(tl[4].set, 3);
    assert.equal(tl[4].type, 'work');

    const fake = createFakeClock(0);
    const cues: TimerCueEvent[] = [];
    const engine = new WorkoutTimerEngine(withRest, {
      leadInSec: 0,
      clock: fake.clock,
      wallClock: fake.wallClock,
      onCue: (c) => cues.push(c),
    });

    const startSnap = engine.start();
    // Lead-in disabled => immediately RUNNING at 0ms
    assert.equal(startSnap.state, 'RUNNING');
    assert.equal(startSnap.currentPhase, 'work');
    assert.equal(startSnap.currentSet, 1);
    assert.equal(startSnap.totalSets, 3);
    assert.equal(cues.includes('countdown-tick'), false);

    fake.advance(40000);
    const restSnap = engine.sync();
    assert.equal(restSnap.currentPhase, 'rest');
    assert.equal(restSnap.nextBlock?.set, 2);

    fake.advance(20000);
    const set2Snap = engine.sync();
    assert.equal(set2Snap.currentPhase, 'work');
    assert.equal(set2Snap.currentSet, 2);

    fake.advance(100000);
    const done = engine.sync();
    assert.equal(done.state, 'COMPLETED');
    assert.equal(done.result?.roundsCompleted, 3);
    assert.equal(done.result?.totalElapsedMs, 160000);

    // Zero rest skips rest blocks entirely
    const noRest = { mode: 'interval' as const, workSec: 30, restSec: 0, sets: 4 };
    assert.equal(buildTimeline(noRest).length, 4);
    assert.equal(estimateTotalDurationSec(noRest), 120);
  });

  it('Cancel transitions cleanly and Reset returns to IDLE', () => {
    const fake = createFakeClock(0);
    const engine = new WorkoutTimerEngine(
      { mode: 'stopwatch' },
      { leadInSec: 0, clock: fake.clock, wallClock: fake.wallClock }
    );

    engine.start();
    fake.advance(5000);
    assert.equal(engine.cancel().state, 'CANCELLED');
    const resetSnap = engine.reset();
    assert.equal(resetSnap.state, 'IDLE');
    assert.equal(resetSnap.elapsedMs, 0);
  });
});
