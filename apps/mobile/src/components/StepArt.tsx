import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import type { ColorTokens } from '@/theme/tokens';

const SIZE = 92;

const CONFETTI: { top: number; start: number; size: number; color: keyof ColorTokens }[] = [
  { top: 4, start: 6, size: 9, color: 'accentPink' },
  { top: 0, start: 62, size: 7, color: 'accentStar' },
  { top: 26, start: 84, size: 10, color: 'accentBlue' },
  { top: 72, start: 2, size: 7, color: 'tileMint' },
  { top: 82, start: 74, size: 9, color: 'accentPink' },
];

/** A small picture of what a step is about, drawn here: a tilted card with confetti around it. */
export function StepArt({ icon }: { icon: keyof typeof Ionicons.glyphMap }) {
  const { colors, radius, shadow } = useTheme();
  return (
    <View style={styles.art} accessibilityElementsHidden importantForAccessibility="no">
      {CONFETTI.map((dot) => (
        <View
          key={`${dot.top}-${dot.start}`}
          style={{
            position: 'absolute',
            top: dot.top,
            start: dot.start,
            width: dot.size,
            height: dot.size,
            borderRadius: dot.size / 2,
            backgroundColor: colors[dot.color],
          }}
        />
      ))}
      <View
        style={[
          styles.card,
          shadow.floating,
          {
            borderRadius: radius.lg,
            backgroundColor: colors.primary,
            experimental_backgroundImage: `linear-gradient(135deg, ${colors.primaryLight}, ${colors.primary})`,
          },
        ]}
      >
        <Ionicons name={icon} size={32} color={colors.textOnPrimary} />
      </View>
    </View>
  );
}

const CIRCLES: { color: keyof ColorTokens; size: number; opacity: number; place: object }[] = [
  { color: 'accentBlue', size: 240, opacity: 0.1, place: { top: 0, end: -40 } },
  { color: 'accentStar', size: 180, opacity: 0.05, place: { top: 300, start: -90 } },
  { color: 'success', size: 220, opacity: 0.06, place: { bottom: -40, end: -60 } },
];

/** Three faint circles behind a decorated step. */
export function StepBackdrop() {
  const { colors } = useTheme();
  return (
    <View style={[StyleSheet.absoluteFill, styles.clip]} pointerEvents="none">
      {CIRCLES.map((circle) => (
        <View
          key={circle.color}
          style={[
            styles.circle,
            circle.place,
            {
              width: circle.size,
              height: circle.size,
              borderRadius: circle.size / 2,
              opacity: circle.opacity,
              backgroundColor: colors[circle.color],
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  art: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  card: {
    width: 62,
    height: 62,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-8deg' }],
  },
  clip: { overflow: 'hidden' },
  circle: { position: 'absolute' },
});
