import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import type { ColorTokens } from '@/theme/tokens';
import { planIcon } from './PlanCard';
import type { Plan } from './queries';

const DOTS: { tile: keyof ColorTokens; size: number; top: string; start: string }[] = [
  { tile: 'tilePeach', size: 0.16, top: '18%', start: '18%' },
  { tile: 'tileMint', size: 0.1, top: '66%', start: '22%' },
  { tile: 'tileBlue', size: 0.13, top: '60%', start: '74%' },
  { tile: 'tilePink', size: 0.07, top: '22%', start: '72%' },
];

/** Stands in for a plan's own picture: what it is about, on the app's lavender. Fills its parent. */
export function PlanPicture({
  plan,
  size,
}: {
  plan: Pick<Plan, 'kind' | 'activity'>;
  /** The width of the disc in the middle. */
  size: number;
}) {
  const { colors } = useTheme();
  const round = (width: number) => ({ width, height: width, borderRadius: width / 2 });
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.centre, { backgroundColor: colors.primarySoft }]}
    >
      {DOTS.map(({ tile, size: share, top, start }) => (
        <View
          key={tile}
          style={[
            styles.dot,
            round(size * share * 2.4),
            {
              backgroundColor: colors[tile],
              top: top as `${number}%`,
              start: start as `${number}%`,
            },
          ]}
        />
      ))}
      <View style={[styles.centre, round(size), { backgroundColor: colors.surface }]}>
        <Ionicons name={planIcon(plan)} size={size * 0.5} color={colors.primary} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', opacity: 0.7 },
});
