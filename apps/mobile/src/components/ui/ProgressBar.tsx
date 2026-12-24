import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { AppText } from './AppText';

interface ProgressBarProps {
  /** Steps finished so far, including the current one (1 of 5 = 1). */
  value: number;
  max: number;
  /** One short pill per step, the current one longer (the two-step sign-up uses this). */
  segmented?: boolean;
  /** Names the segments, which then share the full width equally. */
  labels?: string[];
  /** A fine line with strong names, under the words of a page. */
  thin?: boolean;
}

/** Shows how far through a short flow the person is. Purely visual: the step text carries the meaning. */
export function ProgressBar({
  value,
  max,
  segmented = false,
  labels,
  thin = false,
}: ProgressBarProps) {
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
                thin && styles.thin,
                {
                  borderRadius: radius.pill,
                  backgroundColor: i < clamped ? colors.primary : colors.border,
                },
              ]}
            />
            <AppText
              variant={thin ? 'small' : 'caption'}
              color={i >= clamped ? 'textSecondary' : thin ? 'text' : 'primary'}
            >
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
                backgroundColor: i === clamped - 1 ? colors.primary : colors.border,
                width: i === clamped - 1 ? 34 : 18,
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
  track: { height: 4, overflow: 'hidden' },
  segments: { flexDirection: 'row', gap: 8 },
  segment: { height: 6 },
  thin: { height: 3 },
  named: { flexDirection: 'row', gap: 8 },
  column: { flex: 1, gap: 6 },
});
