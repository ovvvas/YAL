import type { EquipmentDefinition, EquipmentId, EquipmentPresetId } from './types';

export const CORE_EQUIPMENT: readonly EquipmentDefinition[] = [
  {
    id: 'dumbbell',
    name: { en: 'Dumbbell', fa: 'دمبل' },
    notePlaceholder: { en: 'e.g. 2×10 kg, 2×20 kg', fa: 'مثلاً ۲×۱۰ کیلو، ۲×۲۰ کیلو' },
  },
  {
    id: 'kettlebell',
    name: { en: 'Kettlebell', fa: 'کتل‌بل' },
    notePlaceholder: { en: 'e.g. 16 kg, 24 kg', fa: 'مثلاً ۱۶ کیلو، ۲۴ کیلو' },
  },
  {
    id: 'jump-rope',
    name: { en: 'Jump Rope', fa: 'طناب' },
    notePlaceholder: { en: 'e.g. Speed rope', fa: 'مثلاً طناب سرعتی' },
  },
  {
    id: 'parallettes',
    name: { en: 'Push-up Bars / Parallettes', fa: 'پایه شنا' },
    notePlaceholder: { en: 'e.g. Low wood parallettes', fa: 'مثلاً پایه چوبی کوتاه' },
  },
  {
    id: 'long-band',
    name: { en: 'Long Resistance Band', fa: 'کش بلند' },
    notePlaceholder: { en: 'e.g. Red (light), Black (medium)', fa: 'مثلاً قرمز (سبک)، مشکی (متوسط)' },
  },
  {
    id: 'loop-band',
    name: { en: 'Loop Band / Mini Band', fa: 'کش لوپ' },
    notePlaceholder: { en: 'e.g. Fabric set (3 levels)', fa: 'مثلاً ست پارچه‌ای ۳ سطحی' },
  },
  {
    id: 'pull-up-bar',
    name: { en: 'Pull-up Bar', fa: 'بارفیکس' },
    notePlaceholder: { en: 'e.g. Doorway or wall-mounted', fa: 'مثلاً دیواری یا چارچوب در' },
  },
  {
    id: 'plyo-box',
    name: { en: 'Step / Plyo Box', fa: 'استپ' },
    notePlaceholder: { en: 'e.g. 20 / 24 in wood box', fa: 'مثلاً باکس ۵۰/۶۰ سانتی' },
  },
  {
    id: 'sandbag',
    name: { en: 'Sandbag', fa: 'سندبگ / کیسه' },
    notePlaceholder: { en: 'e.g. 20 kg adjustable', fa: 'مثلاً ۲۰ کیلویی قابل تنظیم' },
  },
  {
    id: 'med-ball',
    name: { en: 'Medicine Ball', fa: 'مدیسن بال' },
    notePlaceholder: { en: 'e.g. 9 kg wall ball', fa: 'مثلاً وال‌بال ۹ کیلو' },
  },
  {
    id: 'push-up-handles',
    name: { en: 'Push-up Handles', fa: 'دسته شنا' },
    notePlaceholder: { en: 'e.g. Rotating grips', fa: 'مثلاً دستگیره ثابت یا چرخان' },
  },
  {
    id: 'ab-wheel',
    name: { en: 'Ab Wheel', fa: 'چرخ شکم' },
    notePlaceholder: { en: 'e.g. Dual-wheel roller', fa: 'مثلاً دوچرخ با پد زانو' },
  },
] as const;

export const EQUIPMENT_BY_ID: Record<EquipmentId, EquipmentDefinition> = CORE_EQUIPMENT.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<EquipmentId, EquipmentDefinition>
);

export const EQUIPMENT_PRESETS: Record<EquipmentPresetId, readonly EquipmentId[]> = {
  travel: [],
  minimal: ['kettlebell', 'jump-rope', 'long-band', 'loop-band', 'pull-up-bar'],
  full: CORE_EQUIPMENT.map((e) => e.id),
};
