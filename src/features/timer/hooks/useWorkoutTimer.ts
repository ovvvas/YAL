import { useCallback, useEffect, useRef, useState } from 'react';
import {
  playCueBeep,
  triggerHaptic,
  wakeLockService,
} from '../../../core/audio/feedbackService';
import { useAppSettings } from '../../../core/context/AppSettingsContext';
import { eventBus } from '../../../core/events/eventBus';
import {
  WorkoutTimerEngine,
  type TimerConfig,
  type TimerCueEvent,
  type TimerSessionResult,
  type TimerSnapshot,
  type TimerSplit,
} from '../engine';

export interface UseWorkoutTimerOptions {
  /** Override Phase 1 lead-in countdown seconds (useful for embedded Phase 4/5 WODs). */
  leadInSec?: number;
  /** Disable default app audio/haptics handling if a consumer supplies custom handlers. */
  disableDefaultFeedback?: boolean;
  /** Fired on every audio/haptic transition cue. */
  onCue?: (cue: TimerCueEvent) => void;
  /** Fired when a session completes naturally or via finish(). */
  onComplete?: (result: TimerSessionResult) => void;
}

export interface UseWorkoutTimerReturn {
  snapshot: TimerSnapshot;
  wakeLockActive: boolean;
  start: () => TimerSnapshot;
  pause: () => TimerSnapshot;
  resume: () => TimerSnapshot;
  reset: () => TimerSnapshot;
  finish: () => TimerSnapshot;
  cancel: () => TimerSnapshot;
  recordSplit: (label?: string) => TimerSplit | null;
}

export function useWorkoutTimer(
  config: TimerConfig,
  options: UseWorkoutTimerOptions = {}
): UseWorkoutTimerReturn {
  const { settings } = useAppSettings();
  const {
    leadInSec = settings.countdownLeadInSeconds,
    disableDefaultFeedback = false,
    onCue,
    onComplete,
  } = options;

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const callbacksRef = useRef({ onCue, onComplete, disableDefaultFeedback });
  callbacksRef.current = { onCue, onComplete, disableDefaultFeedback };

  const engineRef = useRef<WorkoutTimerEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new WorkoutTimerEngine(config, { leadInSec });
  }

  const [snapshot, setSnapshot] = useState<TimerSnapshot>(() =>
    engineRef.current!.getSnapshot()
  );
  const [wakeLockActive, setWakeLockActive] = useState(false);

  const handleCue = useCallback((cue: TimerCueEvent) => {
    const { disableDefaultFeedback: muted, onCue: customOnCue } = callbacksRef.current;
    if (!muted) {
      const prefs = settingsRef.current;
      switch (cue) {
        case 'countdown-tick':
          playCueBeep('tick', prefs);
          triggerHaptic('light', prefs);
          break;
        case 'warning-tick':
          playCueBeep('warning', prefs);
          triggerHaptic('light', prefs);
          break;
        case 'work-start':
          playCueBeep('go', prefs);
          triggerHaptic('medium', prefs);
          break;
        case 'rest-start':
          playCueBeep('rest', prefs);
          triggerHaptic('medium', prefs);
          break;
        case 'prep-start':
          playCueBeep('tick', prefs);
          triggerHaptic('light', prefs);
          break;
        case 'split':
          triggerHaptic('light', prefs);
          break;
        case 'complete':
          playCueBeep('complete', prefs);
          triggerHaptic('success', prefs);
          break;
      }
    }
    customOnCue?.(cue);
  }, []);

  const handleComplete = useCallback((result: TimerSessionResult) => {
    eventBus.emit('timer:completed', result);
    callbacksRef.current.onComplete?.(result);
  }, []);

  useEffect(() => {
    engineRef.current?.setCallbacks({
      onCue: handleCue,
      onComplete: handleComplete,
    });
  }, [handleCue, handleComplete]);

  // Keep engine lead-in synced with Settings
  useEffect(() => {
    engineRef.current?.setLeadInSec(leadInSec);
  }, [leadInSec]);

  // Keep engine config synced while idle/finished
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setConfig(config);
    setSnapshot(engine.getSnapshot());
  }, [config]);

  const isActive = snapshot.state === 'COUNTDOWN' || snapshot.state === 'RUNNING';

  // Manage Wake Lock strictly while COUNTDOWN or RUNNING
  useEffect(() => {
    let cancelled = false;
    if (isActive && settings.keepScreenAwake) {
      void wakeLockService.acquire().then((ok) => {
        if (!cancelled) setWakeLockActive(ok);
      });
    } else {
      void wakeLockService.release().then(() => {
        if (!cancelled) setWakeLockActive(false);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [isActive, settings.keepScreenAwake]);

  // Release Wake Lock on unmount
  useEffect(() => {
    return () => {
      void wakeLockService.release();
    };
  }, []);

  // Drift-free animation frame loop + throttled fallback interval + visibility recovery
  useEffect(() => {
    if (!isActive) return;
    const engine = engineRef.current!;
    let rafId: number | null = null;
    let lastEmitMs = 0;

    const tick = (nowRaf: number) => {
      // Throttle React re-renders to ~20fps for crisp tenths without burning battery
      if (nowRaf - lastEmitMs >= 45) {
        lastEmitMs = nowRaf;
        setSnapshot(engine.sync());
      }
      if (engine.getSnapshot().state === 'COUNTDOWN' || engine.getSnapshot().state === 'RUNNING') {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    // Fallback for backgrounded tabs where rAF is paused
    const intervalId = window.setInterval(() => {
      setSnapshot(engine.sync());
    }, 500);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        setSnapshot(engine.sync());
        if (settingsRef.current.keepScreenAwake) {
          void wakeLockService.acquire().then(setWakeLockActive);
        }
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isActive]);

  const start = useCallback(() => {
    const snap = engineRef.current!.start();
    setSnapshot(snap);
    return snap;
  }, []);

  const pause = useCallback(() => {
    const snap = engineRef.current!.pause();
    setSnapshot(snap);
    return snap;
  }, []);

  const resume = useCallback(() => {
    const snap = engineRef.current!.resume();
    setSnapshot(snap);
    return snap;
  }, []);

  const reset = useCallback(() => {
    const snap = engineRef.current!.reset();
    setSnapshot(snap);
    return snap;
  }, []);

  const finish = useCallback(() => {
    const snap = engineRef.current!.finish();
    setSnapshot(snap);
    return snap;
  }, []);

  const cancel = useCallback(() => {
    const snap = engineRef.current!.cancel();
    setSnapshot(snap);
    return snap;
  }, []);

  const recordSplit = useCallback((label?: string) => {
    const split = engineRef.current!.recordSplit(label);
    setSnapshot(engineRef.current!.getSnapshot());
    return split;
  }, []);

  return {
    snapshot,
    wakeLockActive,
    start,
    pause,
    resume,
    reset,
    finish,
    cancel,
    recordSplit,
  };
}
