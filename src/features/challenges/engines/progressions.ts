import type {
  ChallengeEngine,
  ChallengeId,
  ChallengeRunState,
  ChallengeSplit,
  ChallengeSummary,
} from '../types';

export interface ProgressionStep {
  index: number;
  groupIndex: number; // wave / stage / trial / round index
  groupLabel: string;
  setLabel: string;
  reps: number;
  exerciseIds: string[];
  secondaryTimerSec?: number; // e.g. plank hold or rest timer
  secondaryLabel?: 'plank' | 'rest' | 'transition';
  transitionText?: string;
}

export interface ProgressionSummary extends ChallengeSummary {
  groupSplits: ChallengeSplit[];
}

/**
 * Pure sequence builders for every structured YAL challenge.
 */
export type JuarezValleyMode = 'standard' | 'professional';

export const JUAREZ_VALLEY_LENGTHS = [5, 10, 15, 20, 25, 30] as const;

export function buildJuarezValleySequence(
  peak: number,
  mode: JuarezValleyMode = 'standard'
): number[] {
  const safePeak = Math.max(2, Math.round(peak));
  const firstHalf: number[] = [];
  let high = safePeak;
  let low = 1;
  while (high >= low) {
    firstHalf.push(high);
    if (low !== high) firstHalf.push(low);
    high -= 1;
    low += 1;
  }
  if (mode === 'professional') {
    return [...firstHalf, ...[...firstHalf].reverse()];
  }
  return firstHalf;
}

export function buildJuarezValleySteps(
  peak: number,
  exerciseId: string,
  transitionExerciseId?: string,
  mode: JuarezValleyMode = 'standard'
): ProgressionStep[] {
  const repSequence = buildJuarezValleySequence(peak, mode);
  return repSequence.map((reps, idx) => ({
    index: idx,
    groupIndex: idx,
    groupLabel: `Round ${idx + 1}`,
    setLabel: `${reps} reps`,
    reps,
    exerciseIds: [exerciseId],
    ...(transitionExerciseId
      ? { secondaryLabel: 'transition' as const, transitionText: transitionExerciseId }
      : {}),
  }));
}

export type LadderDirection = 'up' | 'down' | 'pyramid';

export interface DualLadderRound {
  round: number;
  descReps: number;
  ascReps: number;
}

export function buildLadderSequence(
  direction: LadderDirection,
  startRep: number,
  endRep: number,
  stepSize: number,
  repeatPeak = false
): number[] {
  const step = Math.max(1, Math.round(stepSize));
  const lo = Math.max(1, Math.min(startRep, endRep));
  const hi = Math.max(lo, Math.max(startRep, endRep));
  const asc: number[] = [];
  for (let r = lo; r <= hi; r += step) asc.push(r);
  if (asc[asc.length - 1] !== hi) asc.push(hi);

  if (direction === 'up') {
    return asc;
  }
  if (direction === 'down') {
    return [...asc].reverse();
  }
  const desc = repeatPeak ? [...asc].reverse() : [...asc].reverse().slice(1);
  return [...asc, ...desc];
}

export function buildLadderSteps(
  direction: LadderDirection,
  startRep: number,
  endRep: number,
  stepSize: number,
  exerciseIds: string[],
  repeatPeak = false
): ProgressionStep[] {
  const repsList = buildLadderSequence(direction, startRep, endRep, stepSize, repeatPeak);

  return repsList.map((reps, idx) => ({
    index: idx,
    groupIndex: idx,
    groupLabel: `Rung ${idx + 1}`,
    setLabel: `${reps} reps`,
    reps,
    exerciseIds,
  }));
}

export function buildDualLadderRounds(base: number): DualLadderRound[] {
  const safeBase = Math.max(2, Math.round(base));
  return Array.from({ length: safeBase }, (_, idx) => ({
    round: idx + 1,
    descReps: safeBase - idx,
    ascReps: idx + 1,
  }));
}

export function buildDualLadderSteps(
  base: number,
  descExerciseId: string,
  ascExerciseId: string
): ProgressionStep[] {
  const rounds = buildDualLadderRounds(base);
  const steps: ProgressionStep[] = [];
  rounds.forEach((r, idx) => {
    steps.push({
      index: steps.length,
      groupIndex: idx,
      groupLabel: `Round ${r.round}`,
      setLabel: `↓ ${r.descReps}`,
      reps: r.descReps,
      exerciseIds: [descExerciseId],
    });
    steps.push({
      index: steps.length,
      groupIndex: idx,
      groupLabel: `Round ${r.round}`,
      setLabel: `↑ ${r.ascReps}`,
      reps: r.ascReps,
      exerciseIds: [ascExerciseId],
    });
  });
  return steps;
}

export type MikeTysonTier = 'stations' | 'starter' | 'standard' | 'legend';

export type MikeTysonRunMode = 'station' | 'rep-counter';

export interface MikeTysonStation {
  station: number;
  formula: string;
  reps: number;
}

export function buildMikeTysonStations(stationCount = 10): MikeTysonStation[] {
  const count = Math.max(1, Math.round(stationCount));
  return Array.from({ length: count }, (_, idx) => {
    const station = idx + 1;
    const reps = station * 2 - 1;
    const formula = station === 1 ? '1' : `${station - 1} + ${station} = ${reps}`;
    return { station, formula, reps };
  });
}

export function buildMikeTysonSteps(
  tier: MikeTysonTier,
  restSec: number,
  exerciseId = 'bw-air-squat',
  stationCount = 10
): ProgressionStep[] {
  if (tier === 'stations') {
    const stations = buildMikeTysonStations(stationCount);
    return stations.map((s, idx) => ({
      index: idx,
      groupIndex: idx,
      groupLabel: `Station ${s.station}`,
      setLabel: s.formula,
      reps: s.reps,
      exerciseIds: [exerciseId],
      secondaryTimerSec: idx < stations.length - 1 ? Math.max(0, restSec) : undefined,
      secondaryLabel: idx < stations.length - 1 && restSec > 0 ? 'rest' : undefined,
    }));
  }

  const sets = tier === 'starter' ? 10 : tier === 'standard' ? 10 : 16;
  const reps = tier === 'starter' ? 10 : 25;
  return Array.from({ length: sets }, (_, idx) => ({
    index: idx,
    groupIndex: idx,
    groupLabel: `Round ${idx + 1}`,
    setLabel: `${reps} reps`,
    reps,
    exerciseIds: [exerciseId],
    secondaryTimerSec: idx < sets - 1 ? Math.max(0, restSec) : undefined,
    secondaryLabel: idx < sets - 1 && restSec > 0 ? 'rest' : undefined,
  }));
}

/**
 * Exact Wave After Wave structure (12 sets):
 * Wave 1: 10, 20, 30
 * Wave 2: 30, 20, 10
 * Wave 3: 10, 20, 30
 * Beach:  15, 10, 5
 */
export const WAVE_AFTER_WAVE_MATRIX = [
  { key: 'wave1', label: 'Wave 1', reps: [10, 20, 30] },
  { key: 'wave2', label: 'Wave 2', reps: [30, 20, 10] },
  { key: 'wave3', label: 'Wave 3', reps: [10, 20, 30] },
  { key: 'beach', label: 'Beach', reps: [15, 10, 5] },
] as const;

export function buildWaveAfterWaveSteps(exerciseIds: string[]): ProgressionStep[] {
  const steps: ProgressionStep[] = [];
  WAVE_AFTER_WAVE_MATRIX.forEach((wave, wIdx) => {
    wave.reps.forEach((reps, sIdx) => {
      steps.push({
        index: steps.length,
        groupIndex: wIdx,
        groupLabel: wave.key,
        setLabel: `Set ${sIdx + 1}`,
        reps,
        exerciseIds,
      });
    });
  });
  return steps;
}

/**
 * Exact Five Hundred (500 reps) structure across 5 stages:
 * Stage 1: 10 x 10 (100)
 * Stage 2:  5 x 20 (100)
 * Stage 3:  4 x 25 (100)
 * Stage 4:  2 x 50 (100)
 * Stage 5:  1 x 100 (100)
 */
export const FIVE_HUNDRED_STAGES = [
  { stage: 1, sets: 10, reps: 10 },
  { stage: 2, sets: 5, reps: 20 },
  { stage: 3, sets: 4, reps: 25 },
  { stage: 4, sets: 2, reps: 50 },
  { stage: 5, sets: 1, reps: 100 },
] as const;

export function buildFiveHundredSteps(exerciseId: string): ProgressionStep[] {
  const steps: ProgressionStep[] = [];
  FIVE_HUNDRED_STAGES.forEach((st, stIdx) => {
    for (let s = 1; s <= st.sets; s += 1) {
      steps.push({
        index: steps.length,
        groupIndex: stIdx,
        groupLabel: `Stage ${st.stage}`,
        setLabel: `${s}/${st.sets}`,
        reps: st.reps,
        exerciseIds: [exerciseId],
      });
    }
  });
  return steps;
}

/**
 * Exact Persian Push-up (11 paired rounds):
 * 11 push-ups + 10s plank ... down to 1 push-up + 60s plank.
 */
export function buildPersianPushUpSteps(
  pushUpExerciseId = 'bw-push-up',
  plankExerciseId = 'bw-plank'
): ProgressionStep[] {
  return Array.from({ length: 11 }, (_, idx) => {
    const pushUps = 11 - idx;
    const plankSec = 10 + idx * 5;
    return {
      index: idx,
      groupIndex: idx,
      groupLabel: `Round ${idx + 1}`,
      setLabel: `${pushUps} + ${plankSec}s`,
      reps: pushUps,
      exerciseIds: [pushUpExerciseId],
      secondaryTimerSec: plankSec,
      secondaryLabel: 'plank',
      transitionText: plankExerciseId,
    };
  });
}

/**
 * Exact Seven Trials / Haft Khan (7 exercises × 7 pyramid sets = 49 sets):
 * 7, 14, 28, 49, 28, 14, 7 (147 reps per trial, 1,029 reps total)
 */
export const HAFT_KHAN_PYRAMID = [7, 14, 28, 49, 28, 14, 7] as const;

export function buildHaftKhanSteps(sevenExerciseIds: string[]): ProgressionStep[] {
  const steps: ProgressionStep[] = [];
  sevenExerciseIds.slice(0, 7).forEach((exerciseId, trialIdx) => {
    HAFT_KHAN_PYRAMID.forEach((reps, setIdx) => {
      steps.push({
        index: steps.length,
        groupIndex: trialIdx,
        groupLabel: `Trial ${trialIdx + 1}`,
        setLabel: `Set ${setIdx + 1}`,
        reps,
        exerciseIds: [exerciseId],
      });
    });
  });
  return steps;
}

/**
 * Shared monotonic-clock progression engine backing Juarez Valley, Ladder,
 * Mike Tyson Squats, Wave After Wave, Five Hundred, Persian Push-up, and Haft Khan.
 */
export class StepChallengeEngine
  implements ChallengeEngine<ProgressionStep[], ProgressionStep, ProgressionSummary>
{
  readonly id: ChallengeId;
  private _state: ChallengeRunState = 'IDLE';
  private steps: ProgressionStep[];
  private currentIndex = 0;
  private completedSplits: ChallengeSplit[] = [];
  private groupStartMs = 0;
  private activeGroupIndex = 0;
  private groupSplits: ChallengeSplit[] = [];
  private accumulatedMs = 0;
  private lastResumeTs: number | null = null;
  private clock: () => number;

  constructor(
    id: ChallengeId,
    steps: ProgressionStep[],
    options: { clock?: () => number } = {}
  ) {
    this.id = id;
    this.steps = steps;
    this.clock = options.clock ?? (() => performance.now());
  }

  get state(): ChallengeRunState {
    return this._state;
  }

  getSteps(): readonly ProgressionStep[] {
    return this.steps;
  }

  getCurrentIndex(): number {
    return this.currentIndex;
  }

  getElapsedMs(): number {
    if (this._state === 'RUNNING' && this.lastResumeTs !== null) {
      return this.accumulatedMs + Math.max(0, this.clock() - this.lastResumeTs);
    }
    return this.accumulatedMs;
  }

  configure(steps: ProgressionStep[]): void {
    this.steps = steps;
    this.reset();
  }

  start(): void {
    this.currentIndex = 0;
    this.completedSplits = [];
    this.groupSplits = [];
    this.groupStartMs = 0;
    this.activeGroupIndex = this.steps[0]?.groupIndex ?? 0;
    this.accumulatedMs = 0;
    this.lastResumeTs = this.clock();
    this._state = this.steps.length > 0 ? 'RUNNING' : 'COMPLETED';
  }

  advance(): void {
    if (this._state !== 'RUNNING') return;
    const step = this.steps[this.currentIndex];
    if (!step) return;
    const nowElapsed = this.getElapsedMs();
    const prevTimestamp =
      this.completedSplits.length > 0
        ? this.completedSplits[this.completedSplits.length - 1].timestampMs
        : 0;

    this.completedSplits.push({
      label: `${step.groupLabel} · ${step.setLabel}`,
      durationMs: Math.max(0, nowElapsed - prevTimestamp),
      reps: step.reps * step.exerciseIds.length,
      timestampMs: nowElapsed,
    });

    const nextStep = this.steps[this.currentIndex + 1];
    if (!nextStep || nextStep.groupIndex !== this.activeGroupIndex) {
      const groupReps = this.steps
        .filter((s) => s.groupIndex === this.activeGroupIndex)
        .reduce((sum, s) => sum + s.reps * s.exerciseIds.length, 0);
      this.groupSplits.push({
        label: step.groupLabel,
        durationMs: Math.max(0, nowElapsed - this.groupStartMs),
        reps: groupReps,
        timestampMs: nowElapsed,
      });
      this.groupStartMs = nowElapsed;
      if (nextStep) {
        this.activeGroupIndex = nextStep.groupIndex;
      }
    }

    this.currentIndex += 1;
    if (this.currentIndex >= this.steps.length) {
      this.accumulatedMs = nowElapsed;
      this.lastResumeTs = null;
      this._state = 'COMPLETED';
    }
  }

  pause(): void {
    if (this._state !== 'RUNNING') return;
    this.accumulatedMs = this.getElapsedMs();
    this.lastResumeTs = null;
    this._state = 'PAUSED';
  }

  resume(): void {
    if (this._state !== 'PAUSED') return;
    this.lastResumeTs = this.clock();
    this._state = 'RUNNING';
  }

  finish(): ProgressionSummary {
    if (this._state === 'RUNNING') {
      this.accumulatedMs = this.getElapsedMs();
      this.lastResumeTs = null;
    }
    this._state = 'COMPLETED';
    return this.getSummary();
  }

  reset(): void {
    this._state = 'IDLE';
    this.currentIndex = 0;
    this.completedSplits = [];
    this.groupSplits = [];
    this.groupStartMs = 0;
    this.activeGroupIndex = 0;
    this.accumulatedMs = 0;
    this.lastResumeTs = null;
  }

  getCurrentStep(): ProgressionStep | null {
    if (this._state === 'IDLE' || this._state === 'COMPLETED') return null;
    return this.steps[this.currentIndex] ?? null;
  }

  getCompletedReps(): number {
    return this.completedSplits.reduce((sum, s) => sum + (s.reps ?? 0), 0);
  }

  getTotalPlannedReps(): number {
    return this.steps.reduce((sum, s) => sum + s.reps * s.exerciseIds.length, 0);
  }

  getSummary(): ProgressionSummary {
    const totalElapsedMs = this.getElapsedMs();
    return {
      challengeId: this.id,
      totalElapsedMs,
      totalReps: this.getCompletedReps(),
      completedUnits: this.completedSplits.length,
      totalUnits: this.steps.length,
      splits: [...this.completedSplits],
      groupSplits: [...this.groupSplits],
      metrics: {
        plannedReps: this.getTotalPlannedReps(),
        groupsCompleted: this.groupSplits.length,
      },
    };
  }
}
