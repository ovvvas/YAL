export type EquipmentId =
  | 'dumbbell'
  | 'kettlebell'
  | 'jump-rope'
  | 'parallettes'
  | 'long-band'
  | 'loop-band'
  | 'pull-up-bar'
  | 'plyo-box'
  | 'sandbag'
  | 'med-ball'
  | 'push-up-handles'
  | 'ab-wheel';

export interface EquipmentDefinition {
  id: EquipmentId;
  name: { fa: string; en: string };
  notePlaceholder: { fa: string; en: string };
}

export interface EquipmentItemState {
  owned: boolean;
  note?: string;
}

export interface EquipmentProfile {
  schemaVersion: number;
  items: Record<EquipmentId, EquipmentItemState>;
  updatedAt: string;
}

export type EquipmentPresetId = 'travel' | 'minimal' | 'full';
