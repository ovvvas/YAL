import { getStorageAdapter } from '../../../core/storage/adapters';
import type { CustomTimerPreset } from '../engine/types';

export const CUSTOM_TIMER_PRESETS_KEY = 'yal:timer:custom-presets';

export async function loadCustomPresets(): Promise<CustomTimerPreset[]> {
  try {
    const adapter = await getStorageAdapter();
    const raw = await adapter.get<unknown>(CUSTOM_TIMER_PRESETS_KEY);
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (item): item is CustomTimerPreset =>
        !!item &&
        typeof item === 'object' &&
        typeof (item as CustomTimerPreset).id === 'string' &&
        typeof (item as CustomTimerPreset).name === 'string' &&
        Array.isArray((item as CustomTimerPreset).blocks)
    );
  } catch {
    return [];
  }
}

export async function saveCustomPresets(presets: CustomTimerPreset[]): Promise<void> {
  const adapter = await getStorageAdapter();
  await adapter.set(CUSTOM_TIMER_PRESETS_KEY, presets);
}

export async function upsertCustomPreset(preset: CustomTimerPreset): Promise<CustomTimerPreset[]> {
  const existing = await loadCustomPresets();
  const idx = existing.findIndex((p) => p.id === preset.id);
  const next =
    idx >= 0
      ? existing.map((p, i) => (i === idx ? preset : p))
      : [preset, ...existing];
  await saveCustomPresets(next);
  return next;
}

export async function deleteCustomPreset(id: string): Promise<CustomTimerPreset[]> {
  const existing = await loadCustomPresets();
  const next = existing.filter((p) => p.id !== id);
  await saveCustomPresets(next);
  return next;
}
