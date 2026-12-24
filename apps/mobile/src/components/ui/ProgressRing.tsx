import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { AppText } from './AppText';

interface ProgressRingProps {
  /** 0 to 100. */
  percent: number;
  size?: number;
  thickness?: number;
}

/**
 * A circular progress meter with the number inside, drawn with plain views: each half of the circle
 * is a clipped window in which a half ring turns into sight.
 */
export function ProgressRing({ percent, size = 60, thickness = 5 }: ProgressRingProps) {
  const { colors } = useTheme();
  const degrees = (Math.min(100, Math.max(0, percent)) / 100) * 360;
  const half = size / 2;
  const circle = { width: size, height: size, borderRadius: half, borderWidth: thickness };

  const arc = (side: 'right' | 'left', turn: number) => (
    // `direction: 'ltr'` keeps the geometry the same in Arabic: the ring still fills clockwise.
    <View style={[styles.window, { width: half, height: size, left: side === 'right' ? half : 0 }]}>
      <View
        style={{
          width: size,
          height: size,
          position: 'absolute',
          left: side === 'right' ? -half : 0,
          transform: [{ rotate: `${turn}deg` }],
        }}
      >
        <View
          style={[styles.window, { width: half, height: size, left: side === 'right' ? 0 : half }]}
        >
          <View
            style={[
              circle,
              {
                position: 'absolute',
                left: side === 'right' ? 0 : -half,
                borderColor: colors.primary,
              },
            ]}
          />
        </View>
      </View>
    </View>
  );

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: percent }}
      style={{ width: size, height: size, direction: 'ltr' }}
    >
      <View style={[circle, { borderColor: colors.border }]} />
      {degrees > 0 ? arc('right', Math.min(degrees, 180)) : null}
      {degrees > 180 ? arc('left', degrees - 180) : null}
      <View style={styles.label}>
        <AppText variant="bodyStrong" color="primary">{`${percent}%`}</AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  window: { position: 'absolute', top: 0, overflow: 'hidden' },
  label: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
