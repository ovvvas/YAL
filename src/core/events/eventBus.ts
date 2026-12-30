import type { AppSettings, NavRoute } from '../types';
import type { TimerSessionResult } from '../../features/timer/engine/types';
import type { EquipmentId } from '../../features/equipment/types';
import type { WorkoutLogEntry } from '../../features/wods/types';
import type { ChallengeLogEntry } from '../../features/challenges/types';
import type { TimerLogEntry } from '../../features/profile/types';

export interface AppEventMap {
  'settings:updated': AppSettings;
  'settings:reset': AppSettings;
  'storage:imported': { importedKeys: number };
  'nav:changed': NavRoute;
  'timer:completed': TimerSessionResult;
  'timer:logged': TimerLogEntry;
  'equipment:updated': { ownedIds: EquipmentId[] };
  'exercises:updated': { customCount: number };
  'workout:logged': WorkoutLogEntry;
  'challenge:completed': ChallengeLogEntry;
  'profile:updated': { type: 'profile' | 'weights' | 'goals' | 'strength' };
  'routines:updated': { type: 'routine' | 'schedule' };
}

type EventHandler<Payload> = (payload: Payload) => void;

class TypedEventBus {
  private listeners = new Map<keyof AppEventMap, Set<EventHandler<unknown>>>();

  on<K extends keyof AppEventMap>(event: K, handler: EventHandler<AppEventMap[K]>): () => void {
    let bucket = this.listeners.get(event);
    if (!bucket) {
      bucket = new Set();
      this.listeners.set(event, bucket);
    }
    const wrapped = handler as EventHandler<unknown>;
    bucket.add(wrapped);
    return () => {
      bucket?.delete(wrapped);
    };
  }

  emit<K extends keyof AppEventMap>(event: K, payload: AppEventMap[K]): void {
    const bucket = this.listeners.get(event);
    if (!bucket) return;
    bucket.forEach((fn) => {
      try {
        fn(payload);
      } catch (err) {
        console.error(`[EventBus] Listener error on "${String(event)}"`, err);
      }
    });
  }

  clear(): void {
    this.listeners.clear();
  }
}

export const eventBus = new TypedEventBus();
