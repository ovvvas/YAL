import {
  Activity,
  Dumbbell,
  Flame,
  Heart,
  Shield,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import type { RoutineIconId } from '../types';

export const ROUTINE_ICON_OPTIONS: readonly RoutineIconId[] = [
  'dumbbell',
  'flame',
  'zap',
  'heart',
  'shield',
  'target',
  'activity',
  'sparkles',
];

export function RoutineIcon({
  icon,
  className = 'w-4 h-4',
}: {
  icon: RoutineIconId;
  className?: string;
}) {
  switch (icon) {
    case 'flame':
      return <Flame className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'heart':
      return <Heart className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'target':
      return <Target className={className} />;
    case 'activity':
      return <Activity className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    default:
      return <Dumbbell className={className} />;
  }
}
