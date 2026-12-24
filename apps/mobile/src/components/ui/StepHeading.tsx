import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { ProgressBar } from './ProgressBar';

interface StepHeadingProps {
  /** "Step 1 of 3 · Make a plan". */
  step: string;
  value: number;
  max: number;
  /** Names under the bar, one per step. */
  labels?: string[];
  title: string;
  subtitle?: string;
  /** The bar comes after the words instead of before them. */
  barLast?: boolean;
}

/** The top of one step of a flow: where you are, then what is being asked. */
export function StepHeading({
  step,
  value,
  max,
  labels,
  title,
  subtitle,
  barLast = false,
}: StepHeadingProps) {
  const bar = <ProgressBar thin={barLast} value={value} max={max} labels={labels} />;
  return (
    <View style={styles.wrap}>
      <AppText variant="label" color="primary">
        {step}
      </AppText>
      {barLast ? null : bar}
      <AppText variant="display" accessibilityRole="header" style={barLast ? null : styles.title}>
        {title}
      </AppText>
      {subtitle ? <AppText color="textSecondary">{subtitle}</AppText> : null}
      {barLast ? bar : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  title: { marginTop: 8 },
});
