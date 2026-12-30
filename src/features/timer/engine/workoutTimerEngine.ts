import { buildTimeline, findBlockAtElapsed, getTimelineTotalMs } from './timeline';
import type {
  IntervalBlockType,
  TimerConfig,
  TimerCueEvent,
  TimerEngineOptions,
  TimerSessionResult,
  TimerSnapshot,
  TimerSplit,
  TimerState,
  TimelineBlock,
} from './types';

const DEFAULT_CLOCK = () =>
  typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();

const DEFAULT_WALL_CLOCK = () => new Date().toISOString();

function cueForBlockType(type: IntervalBlockType): TimerCueEvent {
  if (type === 'rest') return 'rest-start';
  if (type === 'prep') return 'prep-start';
  return 'work-start';
}

export class WorkoutTimerEngine {
  private config: TimerConfig;
  private timeline: TimelineBlock[];
  private totalDurationMs: number | null;
  private leadInDurationMs: number;
  private clock: () => number;
  private wallClock: () => string;
  private onCue?: (cue: TimerCueEvent) => void;
  private onComplete?: (result: TimerSessionResult) => void;

  private state: TimerState = 'IDLE';
  private pausedFrom: 'COUNTDOWN' | 'RUNNING' | null = null;

  // Monotonic clock accumulators (never relies on tick accumulation)
  private leadInAccumulatedMs = 0;
  private leadInLastResumeTs: number | null = null;

  private workAccumulatedMs = 0;
  private workLastResumeTs: number | null = null;

  private startedAtIso: string | null = null;
  private roundsCompleted = 0;
  private splits: TimerSplit[] = [];
  private hitTimeCap = false;
  private result: TimerSessionResult | null = null;

  // Transition tracking to avoid duplicate cues and prevent cue storms after wake
  private lastCountdownWholeSec: number | null = null;
  private lastBlockIndex: number | null = null;
  private lastWarningWholeSec: number | null = null;

  constructor(config: TimerConfig, options: TimerEngineOptions = {}) {
    this.config = config;
    this.timeline = buildTimeline(config);
    this.totalDurationMs = getTimelineTotalMs(config, this.timeline);
    const leadSec = options.leadInSec ?? 3;
    this.leadInDurationMs = Math.max(0, Math.round(leadSec)) * 1000;
    this.clock = options.clock ?? DEFAULT_CLOCK;
    this.wallClock = options.wallClock ?? DEFAULT_WALL_CLOCK;
    this.onCue = options.onCue;
    this.onComplete = options.onComplete;
  }

  public setCallbacks(callbacks: {
    onCue?: (cue: TimerCueEvent) => void;
    onComplete?: (result: TimerSessionResult) => void;
  }): void {
    this.onCue = callbacks.onCue;
    this.onComplete = callbacks.onComplete;
  }

  public setLeadInSec(leadInSec: number): void {
    this.leadInDurationMs = Math.max(0, Math.round(leadInSec)) * 1000;
  }

  public setConfig(config: TimerConfig): void {
    this.config = config;
    this.timeline = buildTimeline(config);
    this.totalDurationMs = getTimelineTotalMs(config, this.timeline);
    if (this.state === 'IDLE' || this.state === 'COMPLETED' || this.state === 'CANCELLED') {
      this.reset();
    }
  }

  private emitCue(cue: TimerCueEvent): void {
    this.onCue?.(cue);
  }

  private getCurrentLeadInElapsedMs(now: number): number {
    if (this.state === 'COUNTDOWN' && this.leadInLastResumeTs !== null) {
      return this.leadInAccumulatedMs + Math.max(0, now - this.leadInLastResumeTs);
    }
    return this.leadInAccumulatedMs;
  }

  private getCurrentWorkElapsedMs(now: number): number {
    if (this.state === 'RUNNING' && this.workLastResumeTs !== null) {
      return this.workAccumulatedMs + Math.max(0, now - this.workLastResumeTs);
    }
    return this.workAccumulatedMs;
  }

  public start(): TimerSnapshot {
    const now = this.clock();
    this.clearProgress();
    this.startedAtIso = null;

    // Validate empty custom timer
    if (this.config.mode === 'custom' && this.timeline.length === 0) {
      return this.getSnapshot(now);
    }
    // Validate 0s bounded modes
    if (this.totalDurationMs === 0 && this.config.mode !== 'stopwatch' && this.config.mode !== 'for-time') {
      return this.getSnapshot(now);
    }

    if (this.leadInDurationMs > 0) {
      this.state = 'COUNTDOWN';
      this.pausedFrom = null;
      this.leadInAccumulatedMs = 0;
      this.leadInLastResumeTs = now;
      const initialWhole = Math.ceil(this.leadInDurationMs / 1000);
      this.lastCountdownWholeSec = initialWhole;
      this.emitCue('countdown-tick');
    } else {
      this.beginRunning(now, 0);
    }

    return this.sync(now);
  }

  private beginRunning(now: number, carryOverElapsedMs: number): void {
    this.state = 'RUNNING';
    this.pausedFrom = null;
    this.leadInLastResumeTs = null;
    this.workAccumulatedMs = Math.max(0, carryOverElapsedMs);
    this.workLastResumeTs = now;
    this.startedAtIso = this.wallClock();
    this.lastWarningWholeSec = null;

    if (this.timeline.length > 0) {
      const block = findBlockAtElapsed(this.timeline, this.workAccumulatedMs);
      this.lastBlockIndex = block ? block.index : 0;
      this.emitCue(block ? cueForBlockType(block.type) : 'work-start');
    } else {
      this.lastBlockIndex = 0;
      this.emitCue('work-start');
    }
  }

  public pause(): TimerSnapshot {
    const now = this.clock();
    if (this.state === 'COUNTDOWN') {
      this.leadInAccumulatedMs = this.getCurrentLeadInElapsedMs(now);
      this.leadInLastResumeTs = null;
      this.pausedFrom = 'COUNTDOWN';
      this.state = 'PAUSED';
    } else if (this.state === 'RUNNING') {
      this.workAccumulatedMs = this.getCurrentWorkElapsedMs(now);
      this.workLastResumeTs = null;
      this.pausedFrom = 'RUNNING';
      this.state = 'PAUSED';
    }
    return this.getSnapshot(now);
  }

  public resume(): TimerSnapshot {
    const now = this.clock();
    if (this.state !== 'PAUSED' || !this.pausedFrom) {
      return this.getSnapshot(now);
    }
    if (this.pausedFrom === 'COUNTDOWN') {
      this.state = 'COUNTDOWN';
      this.leadInLastResumeTs = now;
    } else {
      this.state = 'RUNNING';
      this.workLastResumeTs = now;
    }
    this.pausedFrom = null;
    return this.sync(now);
  }

  public cancel(): TimerSnapshot {
    const now = this.clock();
    if (this.state === 'IDLE' || this.state === 'COMPLETED') {
      return this.getSnapshot(now);
    }
    if (this.state === 'COUNTDOWN') {
      this.leadInAccumulatedMs = this.getCurrentLeadInElapsedMs(now);
      this.leadInLastResumeTs = null;
    } else if (this.state === 'RUNNING') {
      this.workAccumulatedMs = this.getCurrentWorkElapsedMs(now);
      this.workLastResumeTs = null;
    }
    this.pausedFrom = null;
    this.state = 'CANCELLED';
    return this.getSnapshot(now);
  }

  public reset(): TimerSnapshot {
    this.state = 'IDLE';
    this.pausedFrom = null;
    this.clearProgress();
    this.startedAtIso = null;
    return this.getSnapshot(this.clock());
  }

  public finish(): TimerSnapshot {
    const now = this.clock();
    if (this.state === 'IDLE' || this.state === 'COMPLETED' || this.state === 'CANCELLED') {
      return this.getSnapshot(now);
    }
    if (this.state === 'COUNTDOWN') {
      // Nothing elapsed yet
      this.state = 'CANCELLED';
      this.leadInLastResumeTs = null;
      return this.getSnapshot(now);
    }
    const elapsedMs = this.getCurrentWorkElapsedMs(now);
    const boundedElapsed =
      this.totalDurationMs !== null ? Math.min(elapsedMs, this.totalDurationMs) : elapsedMs;
    this.finalizeCompletion(now, boundedElapsed, false);
    return this.getSnapshot(now);
  }

  public recordSplit(label?: string): TimerSplit | null {
    const now = this.clock();
    if (this.state !== 'RUNNING' && this.state !== 'PAUSED') {
      return null;
    }
    const timestampMs = this.getCurrentWorkElapsedMs(now);
    const prevTimestamp =
      this.splits.length > 0 ? this.splits[this.splits.length - 1].timestampMs : 0;
    const split: TimerSplit = {
      index: this.splits.length + 1,
      timestampMs,
      deltaMs: Math.max(0, timestampMs - prevTimestamp),
      ...(label ? { label } : {}),
    };
    this.splits = [...this.splits, split];
    if (this.config.mode === 'amrap' || this.config.mode === 'for-time') {
      this.roundsCompleted += 1;
    }
    this.emitCue('split');
    return split;
  }

  /**
   * Synchronizes engine state against the monotonic clock.
   * Safe to call from requestAnimationFrame, fallback interval, or visibilitychange resume.
   */
  public sync(explicitNow?: number): TimerSnapshot {
    const now = explicitNow ?? this.clock();

    if (this.state === 'COUNTDOWN') {
      const leadElapsed = this.getCurrentLeadInElapsedMs(now);
      const leadRemaining = Math.max(0, this.leadInDurationMs - leadElapsed);

      if (leadRemaining <= 0) {
        const carryOver = leadElapsed - this.leadInDurationMs;
        this.leadInAccumulatedMs = this.leadInDurationMs;
        this.leadInLastResumeTs = null;
        this.beginRunning(now, carryOver);
        // Fall through into RUNNING check in case background jump exceeded total duration
      } else {
        const wholeSec = Math.ceil(leadRemaining / 1000);
        if (this.lastCountdownWholeSec !== wholeSec) {
          this.lastCountdownWholeSec = wholeSec;
          this.emitCue('countdown-tick');
        }
        return this.getSnapshot(now);
      }
    }

    if (this.state === 'RUNNING') {
      const elapsedMs = this.getCurrentWorkElapsedMs(now);

      if (this.totalDurationMs !== null && elapsedMs >= this.totalDurationMs) {
        const hitCap = this.config.mode === 'for-time';
        this.finalizeCompletion(now, this.totalDurationMs, hitCap);
        return this.getSnapshot(now);
      }

      if (this.timeline.length > 0) {
        const block = findBlockAtElapsed(this.timeline, elapsedMs);
        if (block) {
          if (this.lastBlockIndex !== null && block.index !== this.lastBlockIndex) {
            this.lastBlockIndex = block.index;
            this.lastWarningWholeSec = null;
            this.emitCue(cueForBlockType(block.type));
          } else {
            this.lastBlockIndex = block.index;
          }

          const blockRemainingMs = Math.max(0, block.endMs - elapsedMs);
          const remainingWholeSec = Math.ceil(blockRemainingMs / 1000);
          const shouldWarn3s = remainingWholeSec >= 1 && remainingWholeSec <= 3 && block.durationMs >= 6000;

          if (shouldWarn3s && this.lastWarningWholeSec !== remainingWholeSec) {
            this.lastWarningWholeSec = remainingWholeSec;
            this.emitCue('warning-tick');
          }
        }
      } else if (this.config.mode === 'for-time' && this.totalDurationMs !== null) {
        const capRemainingMs = Math.max(0, this.totalDurationMs - elapsedMs);
        const capWholeSec = Math.ceil(capRemainingMs / 1000);
        if (capWholeSec >= 1 && capWholeSec <= 3 && this.lastWarningWholeSec !== capWholeSec) {
          this.lastWarningWholeSec = capWholeSec;
          this.emitCue('warning-tick');
        }
      }
    }

    return this.getSnapshot(now);
  }

  private finalizeCompletion(_now: number, finalElapsedMs: number, hitCap: boolean): void {
    this.workAccumulatedMs = finalElapsedMs;
    this.workLastResumeTs = null;
    this.leadInLastResumeTs = null;
    this.pausedFrom = null;
    this.state = 'COMPLETED';
    this.hitTimeCap = hitCap;

    // For EMOM / Tabata / Custom, auto-populate completed rounds if not manually split
    let rounds = this.roundsCompleted;
    if (this.config.mode === 'emom') {
      rounds = this.config.rounds;
    } else if (this.config.mode === 'tabata') {
      rounds = this.config.rounds * this.config.sets;
    } else if (this.config.mode === 'interval') {
      rounds = this.config.sets;
    } else if (this.config.mode === 'custom') {
      rounds = this.timeline.filter((b) => b.type === 'work').length;
    }
    this.roundsCompleted = rounds;

    const endedAt = this.wallClock();
    const sessionResult: TimerSessionResult = {
      mode: this.config.mode,
      config: this.config,
      startedAt: this.startedAtIso ?? endedAt,
      endedAt,
      totalElapsedMs: finalElapsedMs,
      roundsCompleted: this.roundsCompleted,
      splits: [...this.splits],
      ...(this.config.mode === 'for-time' ? { hitTimeCap: hitCap } : {}),
    };
    this.result = sessionResult;

    this.emitCue('complete');
    this.onComplete?.(sessionResult);
  }

  private clearProgress(): void {
    this.leadInAccumulatedMs = 0;
    this.leadInLastResumeTs = null;
    this.workAccumulatedMs = 0;
    this.workLastResumeTs = null;
    this.roundsCompleted = 0;
    this.splits = [];
    this.hitTimeCap = false;
    this.result = null;
    this.lastCountdownWholeSec = null;
    this.lastBlockIndex = null;
    this.lastWarningWholeSec = null;
  }

  public getSnapshot(explicitNow?: number): TimerSnapshot {
    const now = explicitNow ?? this.clock();

    const leadElapsed = this.getCurrentLeadInElapsedMs(now);
    const leadRemaining =
      this.state === 'COUNTDOWN' || (this.state === 'PAUSED' && this.pausedFrom === 'COUNTDOWN')
        ? Math.max(0, this.leadInDurationMs - leadElapsed)
        : 0;

    const rawElapsedMs = this.getCurrentWorkElapsedMs(now);
    const elapsedMs =
      this.totalDurationMs !== null ? Math.min(rawElapsedMs, this.totalDurationMs) : rawElapsedMs;
    const remainingMs =
      this.totalDurationMs !== null ? Math.max(0, this.totalDurationMs - elapsedMs) : null;

    let currentPhase: IntervalBlockType = 'work';
    let currentBlockLabel: string | null = null;
    let currentBlockIndex = 0;
    let currentBlockRemainingMs: number | null = remainingMs;
    let nextBlock: TimelineBlock | null = null;
    let currentRound = 1;
    let totalRounds = 1;
    let currentSet = 1;
    let totalSets = 1;
    let displayMs = elapsedMs;
    let isWarningLast5s = false;

    if (this.state === 'COUNTDOWN' || (this.state === 'PAUSED' && this.pausedFrom === 'COUNTDOWN')) {
      currentPhase = 'prep';
      displayMs = leadRemaining;
      currentBlockRemainingMs = leadRemaining;
      isWarningLast5s = leadRemaining > 0 && leadRemaining <= 3000;
      if (this.timeline.length > 0) {
        nextBlock = this.timeline[0];
        totalRounds = nextBlock.totalRounds;
        totalSets = nextBlock.totalSets;
      }
    } else if (this.timeline.length > 0) {
      const block = findBlockAtElapsed(this.timeline, this.state === 'IDLE' ? 0 : elapsedMs);
      if (block) {
        currentPhase = block.type;
        currentBlockLabel = block.label;
        currentBlockIndex = block.index;
        currentRound = block.round;
        totalRounds = block.totalRounds;
        currentSet = block.set;
        totalSets = block.totalSets;
        currentBlockRemainingMs =
          this.state === 'IDLE'
            ? block.durationMs
            : this.state === 'COMPLETED'
              ? 0
              : Math.max(0, block.endMs - elapsedMs);
        nextBlock = this.timeline[block.index + 1] ?? null;

        // Countdown & interval modes display remaining time of active block
        displayMs = currentBlockRemainingMs;
        isWarningLast5s =
          this.state === 'RUNNING' &&
          currentBlockRemainingMs > 0 &&
          currentBlockRemainingMs <= 5000 &&
          block.durationMs >= 8000;
      }
    } else if (this.config.mode === 'for-time') {
      currentPhase = 'work';
      displayMs = elapsedMs;
      currentBlockRemainingMs = remainingMs;
      isWarningLast5s =
        this.state === 'RUNNING' &&
        remainingMs !== null &&
        remainingMs > 0 &&
        remainingMs <= 5000;
    } else {
      // Stopwatch
      currentPhase = 'work';
      displayMs = elapsedMs;
      currentBlockRemainingMs = null;
    }

    const progress =
      this.totalDurationMs !== null && this.totalDurationMs > 0
        ? Math.max(0, Math.min(1, elapsedMs / this.totalDurationMs))
        : 0;

    return {
      state: this.state,
      mode: this.config.mode,
      config: this.config,
      pausedFrom: this.pausedFrom,
      leadInDurationMs: this.leadInDurationMs,
      leadInRemainingMs: leadRemaining,
      elapsedMs,
      remainingMs,
      displayMs,
      totalDurationMs: this.totalDurationMs,
      progress,
      currentPhase,
      currentBlockLabel,
      currentBlockIndex,
      totalBlocks: this.timeline.length,
      currentBlockRemainingMs,
      nextBlock,
      currentRound,
      totalRounds,
      currentSet,
      totalSets,
      roundsCompleted: this.roundsCompleted,
      splits: this.splits,
      isWarningLast5s,
      hitTimeCap: this.hitTimeCap,
      result: this.result,
    };
  }
}
