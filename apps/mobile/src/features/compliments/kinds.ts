import type Ionicons from '@expo/vector-icons/Ionicons';
import type { ComplimentKind } from './queries';

/** Every compliment there is, in the order they are offered. */
export const COMPLIMENTS: { kind: ComplimentKind; icon: keyof typeof Ionicons.glyphMap }[] = [
  { kind: 'GREAT_ENERGY', icon: 'flash-outline' },
  { kind: 'KIND', icon: 'heart-outline' },
  { kind: 'FUNNY', icon: 'happy-outline' },
  { kind: 'GOOD_LISTENER', icon: 'ear-outline' },
  { kind: 'INTERESTING', icon: 'bulb-outline' },
  { kind: 'WELCOMING', icon: 'hand-left-outline' },
];
export const iconOf = (kind: ComplimentKind) =>
  COMPLIMENTS.find((c) => c.kind === kind)?.icon ?? 'sparkles-outline';
