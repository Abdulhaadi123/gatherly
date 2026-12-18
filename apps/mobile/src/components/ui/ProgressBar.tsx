import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { AppText } from './AppText';

interface ProgressBarProps {
  /** Steps finished so far, including the current one (1 of 5 = 1). */
  value: number;
  max: number;
  /** Draw `max` separate pills instead of one continuous bar (the two-step sign-up uses this). */
  segmented?: boolean;
  /** Names the segments, which then share the full width equally. */
  labels?: string[];
}

/** Shows how far through a short flow the person is. Purely visual: the step text carries the meaning. */
export function ProgressBar({ value, max, segmented = false, labels }: ProgressBarProps) {
  const { colors, radius } = useTheme();
  const clamped = Math.min(Math.max(value, 0), max);

  if (labels) {
    return (
      <View style={styles.named} accessibilityElementsHidden importantForAccessibility="no">
        {labels.map((label, i) => (
          <View key={label} style={styles.column}>
            <View
              style={[
                styles.segment,
                {
                  borderRadius: radius.pill,
                  backgroundColor: i < clamped ? colors.primary : colors.border,
                },
              ]}
            />
            <AppText variant="caption" color={i < clamped ? 'primary' : 'textSecondary'}>
              {label}
            </AppText>
          </View>
        ))}
      </View>
    );
  }

  if (segmented) {
    return (
      <View style={styles.segments} accessibilityElementsHidden importantForAccessibility="no">
        {Array.from({ length: max }, (_, i) => (
          <View
            key={i}
            style={[
              styles.segment,
              {
                borderRadius: radius.pill,
                backgroundColor: i < clamped ? colors.primary : colors.border,
                flex: i < clamped ? 2 : 1,
              },
            ]}
          />
        ))}
      </View>
    );
  }

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={[styles.track, { borderRadius: radius.pill, backgroundColor: colors.border }]}
    >
      <View
        style={{
          width: `${(clamped / max) * 100}%`,
          height: '100%',
          borderRadius: radius.pill,
          backgroundColor: colors.primary,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 6, overflow: 'hidden' },
  segments: { flexDirection: 'row', gap: 8, width: 120 },
  segment: { height: 6 },
  named: { flexDirection: 'row', gap: 8 },
  column: { flex: 1, gap: 6 },
});
