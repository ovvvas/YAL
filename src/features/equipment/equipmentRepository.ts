import { eventBus } from '../../core/events/eventBus';
import { getStorageAdapter } from '../../core/storage/adapters';
import { CORE_EQUIPMENT, EQUIPMENT_PRESETS } from './catalog';
import type { EquipmentId, EquipmentItemState, EquipmentPresetId, EquipmentProfile } from './types';

export const EQUIPMENT_STORAGE_KEY = 'yal:equipment:profile';
export const EQUIPMENT_SCHEMA_VERSION = 1;

export function createEmptyEquipmentItems(): Record<EquipmentId, EquipmentItemState> {
  return CORE_EQUIPMENT.reduce(
    (acc, item) => {
      acc[item.id] = { owned: false };
      return acc;
    },
    {} as Record<EquipmentId, EquipmentItemState>
  );
}

export function createDefaultEquipmentProfile(): EquipmentProfile {
  return {
    schemaVersion: EQUIPMENT_SCHEMA_VERSION,
    items: createEmptyEquipmentItems(),
    updatedAt: new Date().toISOString(),
  };
}

export function getOwnedEquipmentIds(profile: EquipmentProfile): EquipmentId[] {
  return CORE_EQUIPMENT.map((item) => item.id).filter((id) => profile.items[id]?.owned);
}

function normalizeProfile(raw: unknown): EquipmentProfile {
  const base = createDefaultEquipmentProfile();
  if (!raw || typeof raw !== 'object') return base;
  const candidate = raw as Partial<EquipmentProfile>;
  const rawItems =
    candidate.items && typeof candidate.items === 'object' ? candidate.items : ({} as Record<string, unknown>);

  for (const def of CORE_EQUIPMENT) {
    const entry = (rawItems as Record<string, unknown>)[def.id];
    if (entry && typeof entry === 'object') {
      const obj = entry as Partial<EquipmentItemState>;
      base.items[def.id] = {
        owned: Boolean(obj.owned),
        ...(typeof obj.note === 'string' && obj.note.trim().length > 0
          ? { note: obj.note.trim() }
          : {}),
      };
    }
  }
  if (typeof candidate.updatedAt === 'string') {
    base.updatedAt = candidate.updatedAt;
  }
  return base;
}

export async function loadEquipmentProfile(): Promise<EquipmentProfile> {
  const adapter = await getStorageAdapter();
  const stored = await adapter.get<unknown>(EQUIPMENT_STORAGE_KEY);
  const normalized = normalizeProfile(stored);
  if (!stored) {
    await adapter.set(EQUIPMENT_STORAGE_KEY, normalized);
  }
  return normalized;
}

export async function saveEquipmentProfile(profile: EquipmentProfile): Promise<EquipmentProfile> {
  const next: EquipmentProfile = {
    ...normalizeProfile(profile),
    updatedAt: new Date().toISOString(),
  };
  const adapter = await getStorageAdapter();
  await adapter.set(EQUIPMENT_STORAGE_KEY, next);
  eventBus.emit('equipment:updated', { ownedIds: getOwnedEquipmentIds(next) });
  return next;
}

export async function applyEquipmentPreset(
  current: EquipmentProfile,
  presetId: EquipmentPresetId
): Promise<EquipmentProfile> {
  const ownedSet = new Set<EquipmentId>(EQUIPMENT_PRESETS[presetId]);
  const nextItems = { ...current.items };
  for (const def of CORE_EQUIPMENT) {
    nextItems[def.id] = {
      ...nextItems[def.id],
      owned: ownedSet.has(def.id),
    };
  }
  return saveEquipmentProfile({
    ...current,
    items: nextItems,
  });
}
