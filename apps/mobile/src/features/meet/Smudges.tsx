import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';

/**
 * Stand-ins for the people who liked you. Who they are is never sent to a free account, so there
 * is nothing to blur: these are blobs of colour.
 */
const SMUDGES = [
  'radial-gradient(circle at 35% 30%, #9aa5b1, #4b4540)',
  'radial-gradient(circle at 60% 55%, #7a5446, #d8c6b4)',
  'radial-gradient(circle at 45% 40%, #8a4f6d, #3d2440)',
];

/** One overlapping circle per person, three at most. */
export function Smudges({ count, size }: { count: number; size: number }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      {SMUDGES.slice(0, Math.min(count, SMUDGES.length)).map((smudge, i) => (
        <View
          key={smudge}
          style={[
            styles.face,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              borderColor: colors.surface,
              experimental_backgroundImage: smudge,
              marginStart: i > 0 ? -size * 0.6 : 0,
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center' },
  face: { borderWidth: 3 },
});
