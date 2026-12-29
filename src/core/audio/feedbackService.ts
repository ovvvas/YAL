export type CueKind = 'tick' | 'warning' | 'go' | 'rest' | 'complete';
export type HapticKind = 'light' | 'medium' | 'heavy' | 'success';

interface FeedbackPreferences {
  soundEnabled: boolean;
  beepVolume: number;
  hapticsEnabled: boolean;
}

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (audioCtx) {
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  try {
    audioCtx = new Ctx();
    return audioCtx;
  } catch {
    return null;
  }
}

function scheduleTone(
  ctx: AudioContext,
  frequency: number,
  startOffset: number,
  duration: number,
  gainPeak: number,
  type: OscillatorType = 'sine'
): void {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.001, gainPeak), now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playCueBeep(kind: CueKind, prefs: FeedbackPreferences): boolean {
  if (!prefs.soundEnabled || prefs.beepVolume <= 0) return false;
  const ctx = getAudioContext();
  if (!ctx) return false;

  const vol = Math.max(0, Math.min(1, prefs.beepVolume / 100)) * 0.32;

  switch (kind) {
    case 'tick':
      scheduleTone(ctx, 620, 0, 0.11, vol * 0.72, 'triangle');
      break;
    case 'warning':
      scheduleTone(ctx, 780, 0, 0.12, vol * 0.9, 'triangle');
      break;
    case 'go':
      scheduleTone(ctx, 988, 0, 0.22, vol, 'triangle');
      scheduleTone(ctx, 1318, 0.06, 0.2, vol * 0.7, 'sine');
      break;
    case 'rest':
      scheduleTone(ctx, 520, 0, 0.16, vol * 0.85, 'sine');
      scheduleTone(ctx, 392, 0.14, 0.22, vol * 0.85, 'sine');
      break;
    case 'complete':
      scheduleTone(ctx, 660, 0, 0.14, vol, 'triangle');
      scheduleTone(ctx, 880, 0.14, 0.14, vol, 'triangle');
      scheduleTone(ctx, 1320, 0.28, 0.34, vol, 'triangle');
      break;
  }
  return true;
}

export function isHapticsSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function triggerHaptic(kind: HapticKind, prefs: FeedbackPreferences): boolean {
  if (!prefs.hapticsEnabled || !isHapticsSupported()) return false;
  try {
    switch (kind) {
      case 'light':
        return navigator.vibrate(18);
      case 'medium':
        return navigator.vibrate(38);
      case 'heavy':
        return navigator.vibrate(70);
      case 'success':
        return navigator.vibrate([30, 50, 65]);
    }
  } catch {
    return false;
  }
}

/* Screen Wake Lock helper */
interface WakeLockSentinelLike {
  released: boolean;
  release(): Promise<void>;
  addEventListener(event: 'release', listener: () => void): void;
}

class WakeLockService {
  private sentinel: WakeLockSentinelLike | null = null;

  isSupported(): boolean {
    return (
      typeof navigator !== 'undefined' &&
      'wakeLock' in navigator &&
      typeof (navigator as unknown as { wakeLock?: { request?: unknown } }).wakeLock?.request ===
        'function'
    );
  }

  get active(): boolean {
    return this.sentinel !== null && !this.sentinel.released;
  }

  async acquire(): Promise<boolean> {
    if (!this.isSupported()) return false;
    if (this.active) return true;
    try {
      const wl = (
        navigator as unknown as {
          wakeLock: { request(type: 'screen'): Promise<WakeLockSentinelLike> };
        }
      ).wakeLock;
      const sentinel = await wl.request('screen');
      sentinel.addEventListener('release', () => {
        if (this.sentinel === sentinel) {
          this.sentinel = null;
        }
      });
      this.sentinel = sentinel;
      return true;
    } catch {
      return false;
    }
  }

  async release(): Promise<void> {
    if (!this.sentinel) return;
    try {
      await this.sentinel.release();
    } catch {
      // Ignore already released sentinel
    } finally {
      this.sentinel = null;
    }
  }
}

export const wakeLockService = new WakeLockService();
