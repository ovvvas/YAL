export type TimerMode =
  | 'stopwatch'
  | 'countdown'
  | 'for-time'
  | 'amrap'
  | 'emom'
  | 'tabata'
  | 'interval'
  | 'custom';

export type TimerState =
  | 'IDLE'
  | 'COUNTDOWN'
  | 'RUNNING'
  | 'PAUSED'
  | 'COMPLETED'
  | 'CANCELLED';

export type IntervalBlockType = 'prep' | 'work' | 'rest';

export interface CustomIntervalBlock {
  id: string;
  label: string;
  type: IntervalBlockType;
  durationSec: number;
}

export interface CustomTimerPreset {
  id: string;
  name: string;
  blocks: CustomIntervalBlock[];
  createdAt: string;
}

export interface StopwatchConfig {
  mode: 'stopwatch';
}

export interface CountdownConfig {
  mode: 'countdown';
  durationSec: number;
}

export interface ForTimeConfig {
  mode: 'for-time';
  timeCapSec: number | null;
}

export interface AmrapConfig {
  mode: 'amrap';
  durationSec: number;
}

export interface EmomConfig {
  mode: 'emom';
  intervalSec: number;
  rounds: number;
}

export interface TabataConfig {
  mode: 'tabata';
  workSec: number;
  restSec: number;
  rounds: number;
  sets: number;
  restBetweenSetsSec: number;
}

export interface IntervalConfig {
  mode: 'interval';
  workSec: number;
  restSec: number;
  sets: number;
}

export interface CustomConfig {
  mode: 'custom';
  name?: string;
  blocks: CustomIntervalBlock[];
}

export type TimerConfig =
  | StopwatchConfig
  | CountdownConfig
  | ForTimeConfig
  | AmrapConfig
  | EmomConfig
  | TabataConfig
  | IntervalConfig
  | CustomConfig;

export interface TimelineBlock {
  index: number;
  type: IntervalBlockType;
  label: string;
  durationMs: number;
  startMs: number;
  endMs: number;
  round: number;
  totalRounds: number;
  set: number;
  totalSets: number;
  customBlockId?: string;
}

export interface TimerSplit {
  index: number;
  timestampMs: number;
  deltaMs: number;
  label?: string;
}

export interface TimerSessionResult {
  mode: TimerMode;
  config: TimerConfig;
  startedAt: string;
  endedAt: string;
  totalElapsedMs: number;
  roundsCompleted: number;
  splits: TimerSplit[];
  hitTimeCap?: boolean;
}

export type TimerCueEvent =
  | 'countdown-tick'
  | 'warning-tick'
  | 'work-start'
  | 'rest-start'
  | 'prep-start'
  | 'complete'
  | 'split';

export interface TimerSnapshot {
  state: TimerState;
  mode: TimerMode;
  config: TimerConfig;
  pausedFrom: 'COUNTDOWN' | 'RUNNING' | null;
  leadInDurationMs: number;
  leadInRemainingMs: number;
  elapsedMs: number;
  remainingMs: number | null;
  displayMs: number;
  totalDurationMs: number | null;
  progress: number; // 0..1 for bounded modes, 0 for unbounded
  currentPhase: IntervalBlockType;
  currentBlockLabel: string | null;
  currentBlockIndex: number;
  totalBlocks: number;
  currentBlockRemainingMs: number | null;
  nextBlock: TimelineBlock | null;
  currentRound: number;
  totalRounds: number;
  currentSet: number;
  totalSets: number;
  roundsCompleted: number;
  splits: TimerSplit[];
  isWarningLast5s: boolean;
  hitTimeCap: boolean;
  result: TimerSessionResult | null;
}

export interface TimerEngineOptions {
  leadInSec?: number;
  clock?: () => number;
  wallClock?: () => string;
  onCue?: (cue: TimerCueEvent) => void;
  onComplete?: (result: TimerSessionResult) => void;
}
