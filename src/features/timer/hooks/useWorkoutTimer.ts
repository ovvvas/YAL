import { useCallback, useEffect, useRef, useState } from 'react';
import {
  playCueBeep,
  speakBilingualAnnouncement,
  stopAnnouncements,
  triggerHaptic,
  wakeLockService,
} from '../../../core/audio/feedbackService';
import { useAppSettings } from '../../../core/context/AppSettingsContext';
import { translate, type TranslationKey } from '../../../core/i18n';
import { localizeDigits } from '../../../core/utils/format';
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
  /** Announce interval phase and set transitions using offline Web Speech synthesis. */
  voiceAnnouncements?: boolean;
  /** Fired on every audio/haptic transition cue. */
  onCue?: (cue: TimerCueEvent) => void;
  /** Fired when a session completes naturally or via finish(). */
  onComplete?: (result: TimerSessionResult) => void;
}

export interface UseWorkoutTimerReturn {
  snapshot: TimerSnapshot;
  wakeLockActive: boolean;
  lastAnnouncement: string | null;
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
  const { settings, t } = useAppSettings();
  const {
    leadInSec = settings.countdownLeadInSeconds,
    disableDefaultFeedback = false,
    voiceAnnouncements = false,
    onCue,
    onComplete,
  } = options;

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const tRef = useRef(t);
  tRef.current = t;

  const callbacksRef = useRef({ onCue, onComplete, disableDefaultFeedback, voiceAnnouncements });
  callbacksRef.current = { onCue, onComplete, disableDefaultFeedback, voiceAnnouncements };

  const engineRef = useRef<WorkoutTimerEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new WorkoutTimerEngine(config, { leadInSec });
  }

  const [snapshot, setSnapshot] = useState<TimerSnapshot>(() =>
    engineRef.current!.getSnapshot()
  );
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [lastAnnouncement, setLastAnnouncement] = useState<string | null>(null);

  const buildAnnouncementPair = useCallback(
    (cue: TimerCueEvent, snap: TimerSnapshot): { en: string; fa: string } | null => {
      const pairKey = (key: TranslationKey, paramsEn?: Record<string, string | number>, paramsFa?: Record<string, string | number>) => ({
        en: translate('en', key, paramsEn),
        fa: translate('fa', key, paramsFa ?? paramsEn),
      });

      switch (cue) {
        case 'countdown-tick': {
          const sec = Math.max(1, Math.ceil(snap.leadInRemainingMs / 1000));
          return sec <= 3
            ? { en: localizeDigits(sec, 'en'), fa: localizeDigits(sec, 'fa') }
            : pairKey('timer.announce.getReady');
        }
        case 'prep-start':
          return snap.mode === 'custom' && snap.currentBlockLabel
            ? { en: snap.currentBlockLabel, fa: snap.currentBlockLabel }
            : pairKey('timer.announce.getReady');
        case 'work-start':
          if (snap.mode === 'interval' && snap.totalSets > 1) {
            return pairKey(
              'timer.announce.workSet',
              { current: localizeDigits(snap.currentSet, 'en'), total: localizeDigits(snap.totalSets, 'en') },
              { current: localizeDigits(snap.currentSet, 'fa'), total: localizeDigits(snap.totalSets, 'fa') }
            );
          }
          if ((snap.mode === 'tabata' || snap.mode === 'emom') && snap.totalRounds > 1) {
            return pairKey(
              'timer.announce.workRound',
              { current: localizeDigits(snap.currentRound, 'en'), total: localizeDigits(snap.totalRounds, 'en') },
              { current: localizeDigits(snap.currentRound, 'fa'), total: localizeDigits(snap.totalRounds, 'fa') }
            );
          }
          if (snap.mode === 'custom' && snap.currentBlockLabel) {
            return { en: snap.currentBlockLabel, fa: snap.currentBlockLabel };
          }
          return snap.mode === 'stopwatch' || snap.mode === 'countdown' || snap.mode === 'for-time' || snap.mode === 'amrap'
            ? pairKey('timer.announce.go')
            : pairKey('timer.announce.work');
        case 'rest-start':
          if (snap.currentBlockLabel === 'Set Rest') {
            return pairKey('timer.announce.setRest');
          }
          if (snap.mode === 'interval' && snap.nextBlock && snap.totalSets > 1) {
            return pairKey(
              'timer.announce.restNextSet',
              { next: localizeDigits(snap.nextBlock.set, 'en'), total: localizeDigits(snap.totalSets, 'en') },
              { next: localizeDigits(snap.nextBlock.set, 'fa'), total: localizeDigits(snap.totalSets, 'fa') }
            );
          }
          return pairKey('timer.announce.rest');
        case 'complete':
          return pairKey('timer.announce.complete');
        default:
          return null;
      }
    },
    []
  );

  const handleCue = useCallback((cue: TimerCueEvent) => {
    const {
      disableDefaultFeedback: muted,
      voiceAnnouncements: speak,
      onCue: customOnCue,
    } = callbacksRef.current;
    const prefs = settingsRef.current;
    if (!muted) {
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

    const snap = engineRef.current?.getSnapshot();
    if (snap) {
      const pair = buildAnnouncementPair(cue, snap);
      if (pair) {
        const display =
          prefs.voiceLanguage === 'fa'
            ? pair.fa
            : prefs.voiceLanguage === 'dual'
              ? `${pair.fa} · ${pair.en}`
              : pair.en;
        setLastAnnouncement(display);
        if (!muted && speak) {
          speakBilingualAnnouncement(pair, prefs.voiceLanguage, prefs);
        }
      }
    }

    customOnCue?.(cue);
  }, [buildAnnouncementPair]);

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

  // Release Wake Lock and cancel active announcements on unmount
  useEffect(() => {
    return () => {
      stopAnnouncements();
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
    setLastAnnouncement(null);
    const snap = engineRef.current!.start();
    setSnapshot(snap);
    return snap;
  }, []);

  const pause = useCallback(() => {
    stopAnnouncements();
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
    stopAnnouncements();
    setLastAnnouncement(null);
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
    stopAnnouncements();
    setLastAnnouncement(null);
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
    lastAnnouncement,
    start,
    pause,
    resume,
    reset,
    finish,
    cancel,
    recordSplit,
  };
}
