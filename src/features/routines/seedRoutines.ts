import type { WeekStartDay, WeeklySchedule, WorkoutRoutine } from './types';

export const ROUTINE_COLORS: readonly string[] = [
  '#EA580C', // Vermilion
  '#2563EB', // Cobalt
  '#059669', // Emerald
  '#7C3AED', // Violet
  '#DC2626', // Crimson
  '#D97706', // Amber
  '#0891B2', // Cyan
];

export const ACTIVE_RECOVERY_PRESETS = [
  'light_walking',
  'stretching_mobility',
  'yoga',
  'foam_rolling',
  'light_cycling_swimming',
] as const;

export function createSeedRoutines(nowIso = new Date().toISOString()): WorkoutRoutine[] {
  return [
    {
      id: 'seed-ppl-push',
      title: 'Push — Chest, Shoulders & Triceps',
      description: 'Compound pressing focus paired with controlled tempo push-up work.',
      goal: 'hypertrophy',
      color: '#EA580C',
      icon: 'flame',
      difficulty: 'intermediate',
      estimatedDurationMin: 42,
      exercises: [
        {
          id: 'pe-1',
          exerciseId: 'db-floor-press',
          name: 'Dumbbell Floor Press',
          nameLocalized: { en: 'Dumbbell Floor Press', fa: 'پرس سینه دمبل روی زمین' },
          sets: 4,
          reps: 10,
          restSec: 90,
          rpe: 8,
          notes: '2s lowering tempo, brief pause on floor.',
          order: 0,
          muscleGroups: ['chest', 'triceps'],
        },
        {
          id: 'pe-2',
          exerciseId: 'db-shoulder-press',
          name: 'Dumbbell Shoulder Press',
          nameLocalized: { en: 'Dumbbell Shoulder Press', fa: 'پرس سرشانه دمبل' },
          sets: 3,
          reps: 10,
          restSec: 75,
          order: 1,
          muscleGroups: ['shoulders', 'triceps'],
        },
        {
          id: 'pe-3',
          exerciseId: 'bw-decline-push-up',
          name: 'Decline Push-Up',
          nameLocalized: { en: 'Decline Push-Up', fa: 'شنا شیب‌دار (پا بالا)' },
          sets: 3,
          reps: 12,
          restSec: 60,
          order: 2,
          supersetGroupId: 'A',
          muscleGroups: ['chest', 'shoulders'],
        },
        {
          id: 'pe-4',
          exerciseId: 'bw-diamond-push-up',
          name: 'Diamond Push-Up',
          nameLocalized: { en: 'Diamond Push-Up', fa: 'شنا الماسی' },
          sets: 3,
          reps: 10,
          restSec: 75,
          order: 3,
          supersetGroupId: 'A',
          muscleGroups: ['triceps', 'chest'],
        },
        {
          id: 'pe-5',
          exerciseId: 'bw-pike-push-up',
          name: 'Pike Push-Up',
          nameLocalized: { en: 'Pike Push-Up', fa: 'شنا پایک (سرشانه)' },
          sets: 3,
          reps: 8,
          restSec: 60,
          order: 4,
          muscleGroups: ['shoulders'],
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'seed-ppl-pull',
      title: 'Pull — Back & Biceps',
      description: 'Vertical and horizontal pulling strength with scapular control.',
      goal: 'strength',
      color: '#2563EB',
      icon: 'dumbbell',
      difficulty: 'intermediate',
      estimatedDurationMin: 40,
      exercises: [
        {
          id: 'pl-1',
          exerciseId: 'pb-strict-pull-up',
          name: 'Strict Pull-Up',
          nameLocalized: { en: 'Strict Pull-Up', fa: 'بارفیکس استاندارد' },
          sets: 4,
          reps: 6,
          restSec: 120,
          rpe: 8,
          notes: 'Full dead hang at bottom, chin over bar.',
          order: 0,
          muscleGroups: ['back', 'biceps'],
        },
        {
          id: 'pl-2',
          exerciseId: 'pb-inverted-row',
          name: 'Inverted Row',
          nameLocalized: { en: 'Inverted Row', fa: 'زیربغل معکوس' },
          sets: 4,
          reps: 10,
          restSec: 75,
          order: 1,
          muscleGroups: ['back'],
        },
        {
          id: 'pl-3',
          exerciseId: 'lb-face-pull',
          name: 'Band Face Pull',
          nameLocalized: { en: 'Band Face Pull', fa: 'فیس‌پول با کش' },
          sets: 3,
          reps: 15,
          restSec: 60,
          order: 2,
          supersetGroupId: 'B',
          muscleGroups: ['shoulders', 'back'],
        },
        {
          id: 'pl-4',
          exerciseId: 'lb-pull-apart',
          name: 'Band Pull-Apart',
          nameLocalized: { en: 'Band Pull-Apart', fa: 'کشش کش از جلو (پول‌اپارت)' },
          sets: 3,
          reps: 15,
          restSec: 60,
          order: 3,
          supersetGroupId: 'B',
          muscleGroups: ['back', 'shoulders'],
        },
        {
          id: 'pl-5',
          exerciseId: 'pb-chin-up',
          name: 'Chin-Up',
          nameLocalized: { en: 'Chin-Up', fa: 'بارفیکس مچ برعکس' },
          sets: 2,
          reps: 8,
          restSec: 90,
          order: 4,
          muscleGroups: ['biceps', 'back'],
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'seed-ppl-legs',
      title: 'Legs & Core — Lower Body Power',
      description: 'Balanced bilateral, unilateral, hinge, and core stability session.',
      goal: 'strength',
      color: '#059669',
      icon: 'zap',
      difficulty: 'intermediate',
      estimatedDurationMin: 44,
      exercises: [
        {
          id: 'lg-1',
          exerciseId: 'kb-goblet-squat',
          name: 'Kettlebell Goblet Squat',
          nameLocalized: { en: 'Kettlebell Goblet Squat', fa: 'اسکوات گابلت کتل‌بل' },
          sets: 4,
          reps: 12,
          restSec: 90,
          rpe: 8,
          notes: 'Keep torso upright and drive knees out.',
          order: 0,
          muscleGroups: ['quads', 'glutes'],
        },
        {
          id: 'lg-2',
          exerciseId: 'bw-bulgarian-split-squat',
          name: 'Bulgarian Split Squat',
          nameLocalized: { en: 'Bulgarian Split Squat', fa: 'اسکوات بلغاری' },
          sets: 3,
          reps: 10,
          restSec: 90,
          notes: '10 reps per leg.',
          order: 1,
          muscleGroups: ['quads', 'glutes'],
        },
        {
          id: 'lg-3',
          exerciseId: 'bw-glute-bridge',
          name: 'Glute Bridge',
          nameLocalized: { en: 'Glute Bridge', fa: 'پل باسن' },
          sets: 3,
          reps: 15,
          restSec: 60,
          order: 2,
          muscleGroups: ['glutes', 'hamstrings'],
        },
        {
          id: 'lg-4',
          exerciseId: 'bw-reverse-lunge',
          name: 'Reverse Lunge',
          nameLocalized: { en: 'Reverse Lunge', fa: 'لانج معکوس' },
          sets: 3,
          reps: 12,
          restSec: 60,
          order: 3,
          muscleGroups: ['quads', 'hamstrings'],
        },
        {
          id: 'lg-5',
          exerciseId: 'bw-plank',
          name: 'Forearm Plank',
          nameLocalized: { en: 'Forearm Plank', fa: 'پلانک ساعد' },
          sets: 3,
          durationSec: 45,
          restSec: 45,
          order: 4,
          muscleGroups: ['core'],
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

export function createSeedSchedule(weekStartDay: WeekStartDay = 1): WeeklySchedule {
  // PPL + Active Recovery + Full Rest (well-balanced weekly split)
  return {
    id: 'seed-weekly-ppl',
    name: 'Push / Pull / Legs + Recovery',
    weekStartDay,
    isActive: true,
    days: [
      {
        dayOfWeek: 0, // Sunday
        dayType: 'rest',
        routineIds: [],
        notes: 'Full recovery — sleep & hydration focus.',
      },
      {
        dayOfWeek: 1, // Monday
        dayType: 'workout',
        routineIds: ['seed-ppl-push'],
        reminderTime: '18:00',
      },
      {
        dayOfWeek: 2, // Tuesday
        dayType: 'workout',
        routineIds: ['seed-ppl-pull'],
        reminderTime: '18:00',
      },
      {
        dayOfWeek: 3, // Wednesday
        dayType: 'active_recovery',
        routineIds: [],
        activeRecoveryActivities: ['light_walking', 'stretching_mobility'],
        recoveryDurationMin: 25,
        notes: '20 min hip & thoracic mobility + light walk.',
      },
      {
        dayOfWeek: 4, // Thursday
        dayType: 'workout',
        routineIds: ['seed-ppl-legs'],
        reminderTime: '18:00',
      },
      {
        dayOfWeek: 5, // Friday
        dayType: 'workout',
        routineIds: ['seed-ppl-push'],
        reminderTime: '17:30',
      },
      {
        dayOfWeek: 6, // Saturday
        dayType: 'active_recovery',
        routineIds: [],
        activeRecoveryActivities: ['yoga', 'foam_rolling'],
        recoveryDurationMin: 30,
        notes: 'Easy flow & myofascial release.',
      },
    ],
    overrides: {},
  };
}
