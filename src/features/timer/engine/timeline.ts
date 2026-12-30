import type { TimerConfig, TimelineBlock } from './types';

function clampSec(value: number, min = 1): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.round(value));
}

export function buildTimeline(config: TimerConfig): TimelineBlock[] {
  const blocks: TimelineBlock[] = [];
  let cursorMs = 0;

  const push = (block: Omit<TimelineBlock, 'index' | 'startMs' | 'endMs'>) => {
    const startMs = cursorMs;
    const endMs = startMs + block.durationMs;
    blocks.push({
      ...block,
      index: blocks.length,
      startMs,
      endMs,
    });
    cursorMs = endMs;
  };

  switch (config.mode) {
    case 'stopwatch':
    case 'for-time':
      return [];

    case 'countdown': {
      const durationMs = clampSec(config.durationSec, 1) * 1000;
      push({
        type: 'work',
        label: 'Countdown',
        durationMs,
        round: 1,
        totalRounds: 1,
        set: 1,
        totalSets: 1,
      });
      return blocks;
    }

    case 'amrap': {
      const durationMs = clampSec(config.durationSec, 1) * 1000;
      push({
        type: 'work',
        label: 'AMRAP',
        durationMs,
        round: 1,
        totalRounds: 1,
        set: 1,
        totalSets: 1,
      });
      return blocks;
    }

    case 'emom': {
      const intervalMs = clampSec(config.intervalSec, 5) * 1000;
      const totalRounds = clampSec(config.rounds, 1);
      for (let round = 1; round <= totalRounds; round += 1) {
        push({
          type: 'work',
          label: `EMOM ${round}`,
          durationMs: intervalMs,
          round,
          totalRounds,
          set: 1,
          totalSets: 1,
        });
      }
      return blocks;
    }

    case 'tabata': {
      const workMs = clampSec(config.workSec, 1) * 1000;
      const restMs = Math.max(0, Math.round(config.restSec || 0)) * 1000;
      const totalRounds = clampSec(config.rounds, 1);
      const totalSets = clampSec(config.sets, 1);
      const setRestMs = Math.max(0, Math.round(config.restBetweenSetsSec || 0)) * 1000;

      for (let set = 1; set <= totalSets; set += 1) {
        for (let round = 1; round <= totalRounds; round += 1) {
          push({
            type: 'work',
            label: `Work`,
            durationMs: workMs,
            round,
            totalRounds,
            set,
            totalSets,
          });
          const isLastRoundOfSet = round === totalRounds;
          if (!isLastRoundOfSet && restMs > 0) {
            push({
              type: 'rest',
              label: `Rest`,
              durationMs: restMs,
              round,
              totalRounds,
              set,
              totalSets,
            });
          }
        }
        const isLastSet = set === totalSets;
        if (!isLastSet && setRestMs > 0) {
          push({
            type: 'rest',
            label: `Set Rest`,
            durationMs: setRestMs,
            round: totalRounds,
            totalRounds,
            set,
            totalSets,
          });
        }
      }
      return blocks;
    }

    case 'interval': {
      const workMs = clampSec(config.workSec, 1) * 1000;
      const restMs = Math.max(0, Math.round(config.restSec || 0)) * 1000;
      const totalSets = clampSec(config.sets, 1);

      for (let set = 1; set <= totalSets; set += 1) {
        push({
          type: 'work',
          label: 'Work',
          durationMs: workMs,
          round: 1,
          totalRounds: 1,
          set,
          totalSets,
        });
        const isLastSet = set === totalSets;
        if (!isLastSet && restMs > 0) {
          push({
            type: 'rest',
            label: 'Rest',
            durationMs: restMs,
            round: 1,
            totalRounds: 1,
            set,
            totalSets,
          });
        }
      }
      return blocks;
    }

    case 'custom': {
      const validBlocks = config.blocks.filter(
        (b) => Number.isFinite(b.durationSec) && b.durationSec > 0
      );
      const total = validBlocks.length;
      validBlocks.forEach((b, idx) => {
        push({
          type: b.type,
          label: b.label.trim() || b.type,
          durationMs: Math.round(b.durationSec) * 1000,
          round: idx + 1,
          totalRounds: total,
          set: 1,
          totalSets: 1,
          customBlockId: b.id,
        });
      });
      return blocks;
    }
  }
}

export function getTimelineTotalMs(config: TimerConfig, timeline: TimelineBlock[]): number | null {
  if (config.mode === 'stopwatch') return null;
  if (config.mode === 'for-time') {
    return config.timeCapSec && config.timeCapSec > 0 ? Math.round(config.timeCapSec) * 1000 : null;
  }
  if (timeline.length === 0) return 0;
  return timeline[timeline.length - 1].endMs;
}

export function findBlockAtElapsed(
  timeline: TimelineBlock[],
  elapsedMs: number
): TimelineBlock | null {
  if (timeline.length === 0) return null;
  const clamped = Math.max(0, elapsedMs);
  for (let i = 0; i < timeline.length; i += 1) {
    const block = timeline[i];
    if (clamped < block.endMs) {
      return block;
    }
  }
  return timeline[timeline.length - 1];
}

export function estimateTotalDurationSec(config: TimerConfig): number | null {
  const timeline = buildTimeline(config);
  const totalMs = getTimelineTotalMs(config, timeline);
  return totalMs === null ? null : Math.round(totalMs / 1000);
}
