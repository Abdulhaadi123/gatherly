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
}

/** The top of one step of a flow: where you are, then what is being asked. */
export function StepHeading({ step, value, max, labels, title, subtitle }: StepHeadingProps) {
  return (
    <View style={styles.wrap}>
      <AppText variant="label" color="primary">
        {step}
      </AppText>
      <ProgressBar value={value} max={max} labels={labels} />
      <AppText variant="display" accessibilityRole="header" style={styles.title}>
        {title}
      </AppText>
      {subtitle ? <AppText color="textSecondary">{subtitle}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  title: { marginTop: 8 },
});
