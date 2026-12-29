import { normalizeSearchText } from '../exercises/exerciseService';
import type { EquipmentId } from '../equipment/types';
import type { Wod, WodCategoryTab, WodDifficulty, WodFormat } from './types';

export type DurationBucket = 'all' | 'short' | 'medium' | 'long' | 'extended';

export interface WodQuery {
  categoryTab?: WodCategoryTab;
  difficulty?: WodDifficulty;
  format?: WodFormat;
  durationBucket?: DurationBucket;
  compatibleOnly?: boolean;
  ownedEquipmentIds?: readonly EquipmentId[];
  favoritesOnly?: boolean;
  favoriteIds?: ReadonlySet<string>;
  search?: string;
}

export function isWodCompatible(wod: Wod, ownedSet: ReadonlySet<string>): boolean {
  if (wod.equipmentNeeded.length === 0) return true;
  return wod.equipmentNeeded.every((id) => ownedSet.has(id));
}

export function matchesDurationBucket(minutes: number, bucket: DurationBucket): boolean {
  switch (bucket) {
    case 'all':
      return true;
    case 'short':
      return minutes < 10;
    case 'medium':
      return minutes >= 10 && minutes <= 20;
    case 'long':
      return minutes > 20 && minutes <= 30;
    case 'extended':
      return minutes > 30;
  }
}

export function queryWods(wods: readonly Wod[], query: WodQuery = {}): Wod[] {
  const {
    categoryTab = 'all',
    difficulty,
    format,
    durationBucket = 'all',
    compatibleOnly = false,
    ownedEquipmentIds = [],
    favoritesOnly = false,
    favoriteIds = new Set<string>(),
    search,
  } = query;

  const ownedSet = new Set<string>(ownedEquipmentIds);
  const normSearch = search ? normalizeSearchText(search) : '';
  const tokens = normSearch ? normSearch.split(' ') : [];

  return wods.filter((wod) => {
    // Category tab filtering
    if (categoryTab === 'equipment_matched') {
      if (!isWodCompatible(wod, ownedSet)) return false;
    } else if (
      categoryTab === 'crossfit_verified' ||
      categoryTab === 'community' ||
      categoryTab === 'fun'
    ) {
      if (wod.category !== categoryTab) return false;
    }

    if (compatibleOnly && !isWodCompatible(wod, ownedSet)) return false;
    if (favoritesOnly && !favoriteIds.has(wod.id)) return false;
    if (difficulty && wod.difficulty !== difficulty) return false;
    if (format && wod.format !== format) return false;
    if (!matchesDurationBucket(wod.estimatedMinutes, durationBucket)) return false;

    if (tokens.length > 0) {
      const haystack = normalizeSearchText(
        [
          wod.title.en,
          wod.title.fa,
          wod.description?.en ?? '',
          wod.description?.fa ?? '',
          wod.format,
          wod.difficulty,
        ].join(' ')
      );
      if (!tokens.every((token) => haystack.includes(token))) return false;
    }

    return true;
  });
}
