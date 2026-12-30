import type { Exercise } from '../../exercises/types';

export type IranianScalingLevel = 'beginner' | 'intermediate' | 'advanced';
export type IranianBlockPhase = 'warmup' | 'main' | 'finisher';
export type IranianExerciseKind = 'pushup' | 'plank';

export interface IranianPlanSlot {
  kind: IranianExerciseKind;
  exerciseId: string;
  sets: number;
  /** Rep count for push-up sets */
  reps?: number;
  /** Hold duration in seconds for plank sets */
  holdSec?: number;
  /** Rest between sets in seconds */
  restSec: number;
  /** Optional bilateral note (e.g. Left/Right side plank) */
  perSide?: boolean;
}

export interface ScaledIranianDay {
  day: number;
  week: 1 | 2 | 3 | 4 | 5;
  title: { en: string; fa: string };
  focus: { en: string; fa: string };
  isRecovery?: boolean;
  isFinale?: boolean;
  warmup: IranianPlanSlot[];
  main: IranianPlanSlot[];
  finisher: IranianPlanSlot[];
}

export interface IranianStepItem {
  index: number;
  phase: IranianBlockPhase;
  kind: IranianExerciseKind;
  exerciseId: string;
  setNumber: number;
  totalSets: number;
  reps?: number;
  holdSec?: number;
  restSec: number;
  perSide?: boolean;
}

export interface Iranian30dProgress {
  level: IranianScalingLevel;
  completedDays: number[];
  selectedDay: number;
  updatedAt: string;
}

/**
 * STRICT WHITELIST: Exclusively push-up variations and plank variations.
 * Zero squats, burpees, sit-ups, crunches, lunges, jumping jacks,
 * mountain climbers, deadlifts, pull-ups, dips, or other unrelated moves.
 */
export const ALLOWED_PUSHUP_IDS: readonly string[] = [
  'bw-knee-push-up',
  'bw-incline-push-up',
  'box-incline-push-up',
  'bw-push-up',
  'bw-wide-grip-push-up',
  'bw-diamond-push-up',
  'bw-decline-push-up',
  'bw-pike-push-up',
  'bw-hand-release-push-up',
  'bw-hindu-push-up',
  'bw-archer-push-up',
  'bw-clap-push-up',
  'bw-tempo-push-up',
  'bw-shoulder-tap-push-up',
  'par-push-up',
  'ph-deep-push-up',
  'ph-diamond-push-up',
] as const;

export const ALLOWED_PLANK_IDS: readonly string[] = [
  'bw-plank',
  'bw-high-plank',
  'bw-side-plank',
  'bw-plank-shoulder-tap',
  'bw-up-down-plank',
  'bw-plank-jacks',
  'bw-reverse-plank',
  'bw-long-lever-plank',
  'bw-spiderman-plank',
] as const;

const PUSHUP_ID_SET = new Set<string>(ALLOWED_PUSHUP_IDS);
const PLANK_ID_SET = new Set<string>(ALLOWED_PLANK_IDS);

const EXCLUDED_KEYWORDS = [
  'squat',
  'burpee',
  'sit-up',
  'sit up',
  'situp',
  'crunch',
  'lunge',
  'jumping jack',
  'mountain climber',
  'deadlift',
  'pull-up',
  'pull up',
  'chin-up',
  'dip',
  'row',
  'thruster',
  'swing',
  'snatch',
  'clean',
  'wall ball',
  'slam',
  'twist',
  'jump rope',
  'box jump',
  'step-up',
  'skater',
  'inchworm',
  'bear crawl',
  'high knees',
  'butt kick',
  'calf raise',
  'glute bridge',
  'superman',
  'hollow',
  'handstand',
  'l-sit',
  'اسکوات',
  'برپی',
  'درازنشست',
  'دراز و نشست',
  'کرانچ',
  'لانج',
  'لانچ',
  'پروانه',
  'کوهنورد',
  'ددلیفت',
  'بارفیکس',
  'دیپ',
];

function containsExcludedKeyword(text: string): boolean {
  const lower = text.toLowerCase();
  return EXCLUDED_KEYWORDS.some((kw) => lower.includes(kw));
}

export function isPushUpExercise(exercise: Exercise): boolean {
  if (PUSHUP_ID_SET.has(exercise.id)) return true;
  if (PLANK_ID_SET.has(exercise.id)) return false;
  const hay = `${exercise.id} ${exercise.name.en} ${exercise.name.fa}`;
  if (containsExcludedKeyword(hay)) return false;
  return (
    hay.toLowerCase().includes('push-up') ||
    hay.toLowerCase().includes('push up') ||
    hay.toLowerCase().includes('pushup') ||
    exercise.name.fa.includes('شنا')
  );
}

export function isPlankExercise(exercise: Exercise): boolean {
  if (PLANK_ID_SET.has(exercise.id)) return true;
  if (PUSHUP_ID_SET.has(exercise.id)) return false;
  const hay = `${exercise.id} ${exercise.name.en} ${exercise.name.fa}`;
  if (containsExcludedKeyword(hay)) return false;
  return (
    hay.toLowerCase().includes('plank') ||
    exercise.name.fa.includes('پلانک')
  );
}

function getPushUpForTier(
  slot: 'easy' | 'base' | 'wide' | 'diamond' | 'iranian' | 'decline' | 'pike' | 'tempo' | 'tap' | 'power' | 'archer',
  level: IranianScalingLevel
): string {
  const map: Record<typeof slot, Record<IranianScalingLevel, string>> = {
    easy: {
      beginner: 'bw-incline-push-up',
      intermediate: 'bw-knee-push-up',
      advanced: 'bw-push-up',
    },
    base: {
      beginner: 'bw-knee-push-up',
      intermediate: 'bw-push-up',
      advanced: 'bw-hand-release-push-up',
    },
    wide: {
      beginner: 'bw-incline-push-up',
      intermediate: 'bw-wide-grip-push-up',
      advanced: 'bw-wide-grip-push-up',
    },
    diamond: {
      beginner: 'bw-knee-push-up',
      intermediate: 'bw-push-up',
      advanced: 'bw-diamond-push-up',
    },
    iranian: {
      beginner: 'bw-incline-push-up',
      intermediate: 'bw-hindu-push-up',
      advanced: 'bw-hindu-push-up',
    },
    decline: {
      beginner: 'bw-push-up',
      intermediate: 'bw-decline-push-up',
      advanced: 'bw-decline-push-up',
    },
    pike: {
      beginner: 'bw-incline-push-up',
      intermediate: 'bw-pike-push-up',
      advanced: 'bw-pike-push-up',
    },
    tempo: {
      beginner: 'bw-knee-push-up',
      intermediate: 'bw-tempo-push-up',
      advanced: 'bw-tempo-push-up',
    },
    tap: {
      beginner: 'bw-knee-push-up',
      intermediate: 'bw-shoulder-tap-push-up',
      advanced: 'bw-shoulder-tap-push-up',
    },
    power: {
      beginner: 'bw-push-up',
      intermediate: 'bw-hand-release-push-up',
      advanced: 'bw-clap-push-up',
    },
    archer: {
      beginner: 'bw-wide-grip-push-up',
      intermediate: 'bw-decline-push-up',
      advanced: 'bw-archer-push-up',
    },
  };
  return map[slot][level];
}

function getPlankForTier(
  slot: 'forearm' | 'high' | 'side' | 'tap' | 'updown' | 'jacks' | 'reverse' | 'long' | 'spider',
  level: IranianScalingLevel
): string {
  const map: Record<typeof slot, Record<IranianScalingLevel, string>> = {
    forearm: {
      beginner: 'bw-plank',
      intermediate: 'bw-plank',
      advanced: 'bw-long-lever-plank',
    },
    high: {
      beginner: 'bw-high-plank',
      intermediate: 'bw-high-plank',
      advanced: 'bw-plank-shoulder-tap',
    },
    side: {
      beginner: 'bw-side-plank',
      intermediate: 'bw-side-plank',
      advanced: 'bw-side-plank',
    },
    tap: {
      beginner: 'bw-high-plank',
      intermediate: 'bw-plank-shoulder-tap',
      advanced: 'bw-plank-shoulder-tap',
    },
    updown: {
      beginner: 'bw-plank',
      intermediate: 'bw-up-down-plank',
      advanced: 'bw-up-down-plank',
    },
    jacks: {
      beginner: 'bw-high-plank',
      intermediate: 'bw-plank-jacks',
      advanced: 'bw-plank-jacks',
    },
    reverse: {
      beginner: 'bw-reverse-plank',
      intermediate: 'bw-reverse-plank',
      advanced: 'bw-reverse-plank',
    },
    long: {
      beginner: 'bw-plank',
      intermediate: 'bw-long-lever-plank',
      advanced: 'bw-long-lever-plank',
    },
    spider: {
      beginner: 'bw-high-plank',
      intermediate: 'bw-spiderman-plank',
      advanced: 'bw-spiderman-plank',
    },
  };
  return map[slot][level];
}

function scaleReps(base: number, level: IranianScalingLevel): number {
  const mult = level === 'beginner' ? 0.65 : level === 'intermediate' ? 1 : 1.3;
  return Math.max(4, Math.round(base * mult));
}

function scaleSec(base: number, level: IranianScalingLevel): number {
  const mult = level === 'beginner' ? 0.7 : level === 'intermediate' ? 1 : 1.3;
  return Math.max(15, Math.round((base * mult) / 5) * 5);
}

interface DayBlueprint {
  day: number;
  week: 1 | 2 | 3 | 4 | 5;
  title: { en: string; fa: string };
  focus: { en: string; fa: string };
  isRecovery?: boolean;
  isFinale?: boolean;
  warmup: (level: IranianScalingLevel) => IranianPlanSlot[];
  main: (level: IranianScalingLevel) => IranianPlanSlot[];
  finisher: (level: IranianScalingLevel) => IranianPlanSlot[];
}

const push = (
  exerciseId: string,
  sets: number,
  reps: number,
  restSec: number
): IranianPlanSlot => ({
  kind: 'pushup',
  exerciseId,
  sets,
  reps,
  restSec,
});

const plank = (
  exerciseId: string,
  sets: number,
  holdSec: number,
  restSec: number,
  perSide = false
): IranianPlanSlot => ({
  kind: 'plank',
  exerciseId,
  sets,
  holdSec,
  restSec,
  ...(perSide ? { perSide: true } : {}),
});

const BLUEPRINTS: readonly DayBlueprint[] = [
  // ================= WEEK 1: Foundation & Form =================
  {
    day: 1,
    week: 1,
    title: { en: 'First Line', fa: 'خط شروع' },
    focus: { en: 'Clean push-up form & plank brace', fa: 'فرم دقیق شنا و ثبات پلانک' },
    warmup: (l) => [push(getPushUpForTier('easy', l), 1, scaleReps(6, l), 20), plank('bw-high-plank', 1, scaleSec(20, l), 20)],
    main: (l) => [push(getPushUpForTier('base', l), 3, scaleReps(8, l), 45), plank(getPlankForTier('forearm', l), 3, scaleSec(25, l), 40)],
    finisher: (l) => [plank('bw-high-plank', 1, scaleSec(30, l), 0)],
  },
  {
    day: 2,
    week: 1,
    title: { en: 'Wide Base', fa: 'پایه باز' },
    focus: { en: 'Wide-grip push-ups & side stability', fa: 'شنا دست‌باز و پلانک پهلو' },
    warmup: (l) => [push(getPushUpForTier('easy', l), 1, scaleReps(8, l), 20), plank('bw-high-plank', 1, scaleSec(20, l), 20)],
    main: (l) => [push(getPushUpForTier('wide', l), 3, scaleReps(9, l), 45), plank(getPlankForTier('side', l), 2, scaleSec(20, l), 30, true)],
    finisher: (l) => [plank('bw-plank', 1, scaleSec(30, l), 0)],
  },
  {
    day: 3,
    week: 1,
    title: { en: 'ZorKhaneh Flow', fa: 'جریان زورخانه‌ای' },
    focus: { en: 'Iranian / Hindu push-ups intro', fa: 'آشنایی با شنای ایرانی' },
    warmup: (l) => [plank('bw-high-plank', 1, scaleSec(25, l), 20), push(getPushUpForTier('easy', l), 1, scaleReps(6, l), 20)],
    main: (l) => [push(getPushUpForTier('iranian', l), 3, scaleReps(8, l), 50), plank(getPlankForTier('high', l), 3, scaleSec(30, l), 35)],
    finisher: (l) => [push(getPushUpForTier('base', l), 1, scaleReps(10, l), 0)],
  },
  {
    day: 4,
    week: 1,
    title: { en: 'Steady Tempo', fa: 'تمپوی پیوسته' },
    focus: { en: 'Slow-negative control & forearm hold', fa: 'کنترل آرام پایین رفتن و پلانک' },
    warmup: (l) => [push(getPushUpForTier('easy', l), 1, scaleReps(6, l), 20), plank('bw-plank', 1, scaleSec(20, l), 20)],
    main: (l) => [push(getPushUpForTier('tempo', l), 3, scaleReps(6, l), 55), plank(getPlankForTier('forearm', l), 3, scaleSec(30, l), 40)],
    finisher: (l) => [plank('bw-high-plank', 1, scaleSec(35, l), 0)],
  },
  {
    day: 5,
    week: 1,
    title: { en: 'Diamond Line', fa: 'الماس و ثبات' },
    focus: { en: 'Close-grip strength & shoulder taps', fa: 'قدرت دست‌جمع و ضربه به شانه' },
    warmup: (l) => [plank('bw-high-plank', 1, scaleSec(25, l), 20), push(getPushUpForTier('easy', l), 1, scaleReps(8, l), 20)],
    main: (l) => [push(getPushUpForTier('diamond', l), 3, scaleReps(7, l), 50), plank(getPlankForTier('tap', l), 3, scaleSec(25, l), 40)],
    finisher: (l) => [plank('bw-plank', 1, scaleSec(35, l), 0)],
  },
  {
    day: 6,
    week: 1,
    title: { en: 'Classic Pairs', fa: 'ترکیب کلاسیک' },
    focus: { en: 'Paired push-up + plank sets', fa: 'ست‌های جفتی شنا و پلانک' },
    warmup: (l) => [push(getPushUpForTier('easy', l), 1, scaleReps(8, l), 20)],
    main: (l) => [push(getPushUpForTier('base', l), 4, scaleReps(10, l), 45), plank(getPlankForTier('forearm', l), 4, scaleSec(30, l), 35)],
    finisher: (l) => [push(getPushUpForTier('iranian', l), 1, scaleReps(8, l), 0)],
  },
  {
    day: 7,
    week: 1,
    title: { en: 'Active Plank Recovery', fa: 'ریکاوری فعال پلانک' },
    focus: { en: 'Light plank holds & easy push-ups', fa: 'نگهداری‌های سبک پلانک و شنای ساده' },
    isRecovery: true,
    warmup: (l) => [plank('bw-high-plank', 1, scaleSec(20, l), 20)],
    main: (l) => [plank('bw-reverse-plank', 2, scaleSec(20, l), 30), plank('bw-side-plank', 2, scaleSec(20, l), 30, true)],
    finisher: (l) => [push(getPushUpForTier('easy', l), 1, scaleReps(8, l), 0)],
  },

  // ================= WEEK 2: Volume & Angles =================
  {
    day: 8,
    week: 2,
    title: { en: 'Rising Volume', fa: 'افزایش حجم' },
    focus: { en: 'Building crisp rep capacity', fa: 'افزایش ظرفیت تکرار تمیز' },
    warmup: (l) => [push(getPushUpForTier('easy', l), 1, scaleReps(8, l), 20), plank('bw-high-plank', 1, scaleSec(25, l), 20)],
    main: (l) => [push(getPushUpForTier('base', l), 4, scaleReps(11, l), 45), plank(getPlankForTier('forearm', l), 3, scaleSec(35, l), 40)],
    finisher: (l) => [plank(getPlankForTier('high', l), 1, scaleSec(35, l), 0)],
  },
  {
    day: 9,
    week: 2,
    title: { en: 'Dual Angles', fa: 'زوایای دوگانه' },
    focus: { en: 'Wide & Iranian push-up pairing', fa: 'ترکیب شنا دست‌باز و ایرانی' },
    warmup: (l) => [plank('bw-high-plank', 1, scaleSec(25, l), 20)],
    main: (l) => [push(getPushUpForTier('wide', l), 3, scaleReps(10, l), 45), push(getPushUpForTier('iranian', l), 3, scaleReps(9, l), 50), plank(getPlankForTier('reverse', l), 2, scaleSec(25, l), 35)],
    finisher: (l) => [plank('bw-plank', 1, scaleSec(40, l), 0)],
  },
  {
    day: 10,
    week: 2,
    title: { en: 'High & Low', fa: 'بالا و پایین' },
    focus: { en: 'Decline push-ups & dynamic plank', fa: 'شنا شیب‌منفی و پلانک دینامیک' },
    warmup: (l) => [push(getPushUpForTier('easy', l), 1, scaleReps(8, l), 20)],
    main: (l) => [push(getPushUpForTier('decline', l), 3, scaleReps(9, l), 50), plank(getPlankForTier('updown', l), 3, scaleSec(30, l), 45)],
    finisher: (l) => [plank('bw-high-plank', 1, scaleSec(35, l), 0)],
  },
  {
    day: 11,
    week: 2,
    title: { en: 'Shoulder Pillars', fa: 'ستون شانه' },
    focus: { en: 'Pike push-ups & shoulder-tap planks', fa: 'شنا پایک و پلانک ضربه به شانه' },
    warmup: (l) => [plank('bw-high-plank', 1, scaleSec(25, l), 20)],
    main: (l) => [push(getPushUpForTier('pike', l), 3, scaleReps(8, l), 55), plank(getPlankForTier('tap', l), 3, scaleSec(30, l), 40)],
    finisher: (l) => [push(getPushUpForTier('base', l), 1, scaleReps(12, l), 0)],
  },
  {
    day: 12,
    week: 2,
    title: { en: 'Side Armor', fa: 'زره پهلو' },
    focus: { en: 'Diamond push-ups & side planks', fa: 'شنا الماسی و پلانک پهلو' },
    warmup: (l) => [push(getPushUpForTier('easy', l), 1, scaleReps(8, l), 20)],
    main: (l) => [push(getPushUpForTier('diamond', l), 4, scaleReps(8, l), 50), plank('bw-side-plank', 3, scaleSec(25, l), 35, true)],
    finisher: (l) => [plank(getPlankForTier('forearm', l), 1, scaleSec(40, l), 0)],
  },
  {
    day: 13,
    week: 2,
    title: { en: 'Iron Rhythm', fa: 'ریتم آهنین' },
    focus: { en: 'Iranian push-up volume + plank jacks', fa: 'حجم شنای ایرانی و پلانک جک' },
    warmup: (l) => [plank('bw-high-plank', 1, scaleSec(25, l), 20), push(getPushUpForTier('easy', l), 1, scaleReps(8, l), 20)],
    main: (l) => [push(getPushUpForTier('iranian', l), 4, scaleReps(10, l), 50), plank(getPlankForTier('jacks', l), 3, scaleSec(25, l), 45)],
    finisher: (l) => [plank('bw-plank', 1, scaleSec(45, l), 0)],
  },
  {
    day: 14,
    week: 2,
    title: { en: 'Mid-Point Flush', fa: 'ریکاوری نیمه‌راه' },
    focus: { en: 'Low-fatigue plank & incline flow', fa: 'پلانک کم‌فشار و شنا شیب‌مثبت' },
    isRecovery: true,
    warmup: (l) => [plank('bw-high-plank', 1, scaleSec(20, l), 20)],
    main: (l) => [plank('bw-plank', 2, scaleSec(30, l), 30), plank('bw-reverse-plank', 2, scaleSec(25, l), 30)],
    finisher: (l) => [push(getPushUpForTier('easy', l), 2, scaleReps(8, l), 30)],
  },

  // ================= WEEK 3: Strength, Tempo & Stability =================
  {
    day: 15,
    week: 3,
    title: { en: 'Slow Fire', fa: 'آتش آرام' },
    focus: { en: 'Controlled slow-negative push-ups', fa: 'شنای کنترل‌شده با تمپوی آرام' },
    warmup: (l) => [push(getPushUpForTier('easy', l), 1, scaleReps(8, l), 20), plank('bw-high-plank', 1, scaleSec(30, l), 20)],
    main: (l) => [push(getPushUpForTier('tempo', l), 4, scaleReps(8, l), 55), plank(getPlankForTier('long', l), 3, scaleSec(30, l), 45)],
    finisher: (l) => [plank('bw-high-plank', 1, scaleSec(40, l), 0)],
  },
  {
    day: 16,
    week: 3,
    title: { en: 'Anti-Rotation', fa: 'ضدچرخش' },
    focus: { en: 'Shoulder-tap push-ups & Spiderman plank', fa: 'شنا ضربه به شانه و پلانک اسپایدرمن' },
    warmup: (l) => [plank('bw-high-plank', 1, scaleSec(30, l), 20)],
    main: (l) => [push(getPushUpForTier('tap', l), 4, scaleReps(10, l), 50), plank(getPlankForTier('spider', l), 3, scaleSec(30, l), 45)],
    finisher: (l) => [plank('bw-plank', 1, scaleSec(45, l), 0)],
  },
  {
    day: 17,
    week: 3,
    title: { en: 'High Stack', fa: 'فشار بالاسری' },
    focus: { en: 'Pike & decline combo with up-down plank', fa: 'ترکیب پایک، شیب‌منفی و پلانک بالا-پایین' },
    warmup: (l) => [push(getPushUpForTier('easy', l), 1, scaleReps(8, l), 20)],
    main: (l) => [push(getPushUpForTier('pike', l), 3, scaleReps(10, l), 55), push(getPushUpForTier('decline', l), 3, scaleReps(10, l), 50), plank(getPlankForTier('updown', l), 3, scaleSec(35, l), 45)],
    finisher: (l) => [plank('bw-side-plank', 1, scaleSec(30, l), 20, true)],
  },
  {
    day: 18,
    week: 3,
    title: { en: 'ZorKhaneh Volume', fa: 'حجم زورخانه‌ای' },
    focus: { en: 'High-volume Iranian push-up ladder', fa: 'حجم بالای شنای ایرانی و پلانک' },
    warmup: (l) => [plank('bw-high-plank', 1, scaleSec(30, l), 20)],
    main: (l) => [push(getPushUpForTier('iranian', l), 4, scaleReps(12, l), 50), push(getPushUpForTier('wide', l), 2, scaleReps(12, l), 45), plank(getPlankForTier('forearm', l), 3, scaleSec(40, l), 40)],
    finisher: (l) => [plank('bw-reverse-plank', 1, scaleSec(35, l), 0)],
  },
  {
    day: 19,
    week: 3,
    title: { en: 'Strict Triceps', fa: 'تمرکز پشت‌بازو' },
    focus: { en: 'Diamond push-ups & long-lever hold', fa: 'شنا الماسی و پلانک کشیده' },
    warmup: (l) => [push(getPushUpForTier('easy', l), 1, scaleReps(10, l), 20)],
    main: (l) => [push(getPushUpForTier('diamond', l), 4, scaleReps(10, l), 55), plank(getPlankForTier('long', l), 3, scaleSec(35, l), 45)],
    finisher: (l) => [push(getPushUpForTier('base', l), 1, scaleReps(14, l), 0)],
  },
  {
    day: 20,
    week: 3,
    title: { en: 'Plank Endurance', fa: 'استقامت پلانک' },
    focus: { en: 'Stacked plank medley & standard reps', fa: 'زنجیره پلانک و شنای استاندارد' },
    warmup: (l) => [push(getPushUpForTier('easy', l), 1, scaleReps(8, l), 20)],
    main: (l) => [push(getPushUpForTier('base', l), 4, scaleReps(12, l), 45), plank('bw-plank', 2, scaleSec(45, l), 35), plank('bw-side-plank', 2, scaleSec(30, l), 30, true)],
    finisher: (l) => [plank(getPlankForTier('tap', l), 1, scaleSec(35, l), 0)],
  },
  {
    day: 21,
    week: 3,
    title: { en: 'Controlled Reset', fa: 'بازسازی کنترل‌شده' },
    focus: { en: 'Easy holds & smooth Iranian waves', fa: 'نگهداری‌های سبک و شنای روان' },
    isRecovery: true,
    warmup: (l) => [plank('bw-high-plank', 1, scaleSec(25, l), 20)],
    main: (l) => [plank('bw-reverse-plank', 2, scaleSec(30, l), 30), push(getPushUpForTier('easy', l), 2, scaleReps(10, l), 30)],
    finisher: (l) => [plank('bw-plank', 1, scaleSec(35, l), 0)],
  },

  // ================= WEEK 4: Power, Asymmetry & Endurance =================
  {
    day: 22,
    week: 4,
    title: { en: 'Asymmetric Push', fa: 'فشار نامتقارن' },
    focus: { en: 'Archer / wide progression & side plank', fa: 'شنا کماندار و پلانک پهلو' },
    warmup: (l) => [push(getPushUpForTier('easy', l), 1, scaleReps(10, l), 20), plank('bw-high-plank', 1, scaleSec(30, l), 20)],
    main: (l) => [push(getPushUpForTier('archer', l), 4, scaleReps(8, l), 60), plank('bw-side-plank', 3, scaleSec(35, l), 35, true)],
    finisher: (l) => [plank(getPlankForTier('forearm', l), 1, scaleSec(45, l), 0)],
  },
  {
    day: 23,
    week: 4,
    title: { en: 'Explosive Drive', fa: 'رانش انفجاری' },
    focus: { en: 'Power push-ups & plank jacks', fa: 'شنای انفجاری و پلانک جک' },
    warmup: (l) => [push(getPushUpForTier('easy', l), 1, scaleReps(8, l), 20), plank('bw-high-plank', 1, scaleSec(25, l), 20)],
    main: (l) => [push(getPushUpForTier('power', l), 4, scaleReps(8, l), 60), plank(getPlankForTier('jacks', l), 3, scaleSec(30, l), 45)],
    finisher: (l) => [plank('bw-plank', 1, scaleSec(50, l), 0)],
  },
  {
    day: 24,
    week: 4,
    title: { en: 'Full Angle Circuit', fa: 'مدار همه زوایا' },
    focus: { en: 'Iranian, decline & diamond sequence', fa: 'توالی ایرانی، شیب‌منفی و الماسی' },
    warmup: (l) => [plank('bw-high-plank', 1, scaleSec(30, l), 20)],
    main: (l) => [push(getPushUpForTier('iranian', l), 3, scaleReps(12, l), 45), push(getPushUpForTier('decline', l), 3, scaleReps(10, l), 45), push(getPushUpForTier('diamond', l), 2, scaleReps(10, l), 45)],
    finisher: (l) => [plank(getPlankForTier('updown', l), 2, scaleSec(35, l), 35)],
  },
  {
    day: 25,
    week: 4,
    title: { en: 'Iron Midline', fa: 'میان‌تنه پولادین' },
    focus: { en: 'Long-lever, Spiderman & reverse planks', fa: 'پلانک کشیده، اسپایدرمن و معکوس' },
    warmup: (l) => [push(getPushUpForTier('easy', l), 1, scaleReps(8, l), 20)],
    main: (l) => [plank(getPlankForTier('long', l), 3, scaleSec(40, l), 45), plank(getPlankForTier('spider', l), 3, scaleSec(35, l), 40), plank('bw-reverse-plank', 2, scaleSec(35, l), 35)],
    finisher: (l) => [push(getPushUpForTier('tap', l), 2, scaleReps(10, l), 40)],
  },
  {
    day: 26,
    week: 4,
    title: { en: 'Peak Volume', fa: 'اوج حجم' },
    focus: { en: 'High-output standard & wide sets', fa: 'حجم بالا شنای استاندارد و دست‌باز' },
    warmup: (l) => [plank('bw-high-plank', 1, scaleSec(30, l), 20)],
    main: (l) => [push(getPushUpForTier('base', l), 5, scaleReps(13, l), 50), push(getPushUpForTier('wide', l), 3, scaleReps(12, l), 45)],
    finisher: (l) => [plank(getPlankForTier('forearm', l), 2, scaleSec(45, l), 35)],
  },
  {
    day: 27,
    week: 4,
    title: { en: 'Tempo & Pike Mastery', fa: 'تسلط تمپو و پایک' },
    focus: { en: 'Strict control before finale taper', fa: 'کنترل کامل پیش از جمع‌بندی پایانی' },
    warmup: (l) => [push(getPushUpForTier('easy', l), 1, scaleReps(8, l), 20)],
    main: (l) => [push(getPushUpForTier('tempo', l), 3, scaleReps(10, l), 55), push(getPushUpForTier('pike', l), 3, scaleReps(10, l), 55), plank(getPlankForTier('tap', l), 3, scaleSec(35, l), 40)],
    finisher: (l) => [plank('bw-high-plank', 1, scaleSec(50, l), 0)],
  },
  {
    day: 28,
    week: 4,
    title: { en: 'Pre-Finale Taper', fa: 'تیپر پیش از فینال' },
    focus: { en: 'Fresh shoulders & crisp plank lines', fa: 'شادابی شانه‌ها و خط پلانک تمیز' },
    isRecovery: true,
    warmup: (l) => [plank('bw-high-plank', 1, scaleSec(25, l), 20)],
    main: (l) => [push(getPushUpForTier('easy', l), 2, scaleReps(8, l), 30), plank('bw-plank', 2, scaleSec(35, l), 30)],
    finisher: (l) => [plank('bw-reverse-plank', 1, scaleSec(30, l), 0)],
  },

  // ================= FINALE: Days 29–30 =================
  {
    day: 29,
    week: 5,
    title: { en: 'ZorKhaneh Benchmark', fa: 'آزمون زورخانه‌ای' },
    focus: { en: 'Max-quality Iranian push-ups & long hold', fa: 'شنای ایرانی باکیفیت و پلانک طولانی' },
    isFinale: true,
    warmup: (l) => [push(getPushUpForTier('easy', l), 1, scaleReps(8, l), 25), plank('bw-high-plank', 1, scaleSec(30, l), 25)],
    main: (l) => [push(getPushUpForTier('iranian', l), 4, scaleReps(14, l), 55), push(getPushUpForTier('diamond', l), 2, scaleReps(12, l), 50), plank(getPlankForTier('long', l), 2, scaleSec(45, l), 45)],
    finisher: (l) => [plank('bw-plank', 1, scaleSec(60, l), 0)],
  },
  {
    day: 30,
    week: 5,
    title: { en: 'Grand Finale: 11 → 1', fa: 'فینال بزرگ: ۱۱ به ۱' },
    focus: { en: 'Classic Iranian Push-up & rising plank', fa: 'چالش کلاسیک شنای ایرانی و پلانک صعودی' },
    isFinale: true,
    warmup: (l) => [push(getPushUpForTier('easy', l), 1, scaleReps(6, l), 20), plank('bw-high-plank', 1, scaleSec(25, l), 20)],
    main: (l) => [
      push(getPushUpForTier('iranian', l), 1, scaleReps(11, l), 15),
      plank('bw-plank', 1, scaleSec(20, l), 15),
      push(getPushUpForTier('base', l), 1, scaleReps(9, l), 15),
      plank(getPlankForTier('side', l), 1, scaleSec(25, l), 15, true),
      push(getPushUpForTier('wide', l), 1, scaleReps(7, l), 15),
      plank(getPlankForTier('tap', l), 1, scaleSec(35, l), 15),
      push(getPushUpForTier('diamond', l), 1, scaleReps(5, l), 15),
      plank(getPlankForTier('updown', l), 1, scaleSec(45, l), 15),
      push(getPushUpForTier('power', l), 1, scaleReps(3, l), 15),
    ],
    finisher: (l) => [plank(getPlankForTier('forearm', l), 1, scaleSec(60, l), 0)],
  },
];

export function getScaledDayPlan(day: number, level: IranianScalingLevel): ScaledIranianDay {
  const safeDay = Math.min(30, Math.max(1, Math.round(day)));
  const bp = BLUEPRINTS[safeDay - 1];
  return {
    day: bp.day,
    week: bp.week,
    title: bp.title,
    focus: bp.focus,
    isRecovery: bp.isRecovery,
    isFinale: bp.isFinale,
    warmup: bp.warmup(level),
    main: bp.main(level),
    finisher: bp.finisher(level),
  };
}

export function getAll30DayPlans(level: IranianScalingLevel): ScaledIranianDay[] {
  return BLUEPRINTS.map((bp) => getScaledDayPlan(bp.day, level));
}

export function flattenDaySteps(plan: ScaledIranianDay): IranianStepItem[] {
  const steps: IranianStepItem[] = [];
  const pushPhase = (phase: IranianBlockPhase, slots: readonly IranianPlanSlot[]) => {
    slots.forEach((slot) => {
      for (let s = 1; s <= slot.sets; s += 1) {
        steps.push({
          index: steps.length,
          phase,
          kind: slot.kind,
          exerciseId: slot.exerciseId,
          setNumber: s,
          totalSets: slot.sets,
          reps: slot.reps,
          holdSec: slot.holdSec,
          restSec: slot.restSec,
          ...(slot.perSide ? { perSide: true } : {}),
        });
      }
    });
  };
  pushPhase('warmup', plan.warmup);
  pushPhase('main', plan.main);
  pushPhase('finisher', plan.finisher);
  return steps;
}

export function getDayTotals(plan: ScaledIranianDay): {
  totalPushUpReps: number;
  totalPlankSec: number;
  totalSets: number;
} {
  const all = [...plan.warmup, ...plan.main, ...plan.finisher];
  return all.reduce(
    (acc, slot) => {
      acc.totalSets += slot.sets;
      if (slot.kind === 'pushup') {
        acc.totalPushUpReps += slot.sets * (slot.reps ?? 0);
      } else {
        acc.totalPlankSec += slot.sets * (slot.holdSec ?? 0) * (slot.perSide ? 2 : 1);
      }
      return acc;
    },
    { totalPushUpReps: 0, totalPlankSec: 0, totalSets: 0 }
  );
}

export function computeChallengeTotals(
  completedDays: readonly number[],
  level: IranianScalingLevel
): { completedCount: number; totalPushUpReps: number; totalPlankSec: number } {
  const unique = Array.from(new Set(completedDays)).filter((d) => d >= 1 && d <= 30);
  return unique.reduce(
    (acc, d) => {
      const t = getDayTotals(getScaledDayPlan(d, level));
      acc.totalPushUpReps += t.totalPushUpReps;
      acc.totalPlankSec += t.totalPlankSec;
      return acc;
    },
    { completedCount: unique.length, totalPushUpReps: 0, totalPlankSec: 0 }
  );
}
