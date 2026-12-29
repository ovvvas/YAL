import type { TimerConfig } from '../timer/engine/types';
import type { Wod } from './types';

export function wodToTimerConfig(wod: Wod): TimerConfig {
  if (wod.timerConfigOverride) {
    return wod.timerConfigOverride;
  }

  switch (wod.format) {
    case 'amrap':
      return {
        mode: 'amrap',
        durationSec: Math.max(60, Math.round(wod.estimatedMinutes * 60)),
      };

    case 'emom':
      return {
        mode: 'emom',
        intervalSec: 60,
        rounds: Math.max(1, Math.round(wod.estimatedMinutes)),
      };

    case 'tabata': {
      const rounds = Math.max(4, Math.min(16, Math.round((wod.estimatedMinutes * 60) / 30)));
      return {
        mode: 'tabata',
        workSec: 20,
        restSec: 10,
        rounds,
        sets: 1,
        restBetweenSetsSec: 60,
      };
    }

    case 'for_time':
    case 'chipper':
      return {
        mode: 'for-time',
        timeCapSec: (wod.timeCapMinutes ?? Math.max(10, wod.estimatedMinutes + 5)) * 60,
      };

    case 'custom': {
      const blocks = wod.blocks.map((block, index) => ({
        id: `${wod.id}-b-${index}`,
        label: block.exerciseId,
        type: 'work' as const,
        durationSec: block.durationSec ?? 45,
      }));
      return {
        mode: 'custom',
        name: wod.title.en,
        blocks: blocks.length > 0 ? blocks : [{ id: 'fallback', label: 'Work', type: 'work', durationSec: 60 }],
      };
    }
  }
}
